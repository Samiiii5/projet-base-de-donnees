"""
Peuplement réaliste du Centre Médical de l'INP-HB (Sites Centre et Nord).
Commande idempotente : python manage.py seed_inphb [--reset]
"""

from datetime import date, timedelta
from decimal import Decimal
import random

from django.contrib.auth.hashers import make_password
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from core.audit import log_audit
from core.constants import TARIFS_PRESTATIONS, TAUX_PRISE_EN_CHARGE
from core.models import (
    AvisPatient,
    CentreSante,
    Consultation,
    Document,
    ExamenComplementaire,
    Medicament,
    Patient,
    Prescription,
    PrestationFinanciere,
    Role,
    Utilisateur,
    Visite,
)


class Command(BaseCommand):
    help = 'Charge un jeu de données de démonstration réaliste pour INP-HB Centre et Nord.'

    def add_arguments(self, parser):
        parser.add_argument('--reset', action='store_true', help='Réinitialise les données avant le peuplement.')

    @transaction.atomic
    def handle(self, *args, **options):
        if options['reset']:
            for model in (
                Prescription, PrestationFinanciere, ExamenComplementaire,
                Consultation, Document, Visite, AvisPatient, Patient,
                Medicament, Utilisateur, Role, CentreSante,
            ):
                model.objects.all().delete()
            self.stdout.write(self.style.WARNING('Données existantes effacées.'))

        if CentreSante.objects.exists():
            self.stdout.write(self.style.SUCCESS('Base déjà peuplée (utilisez --reset pour recharger).'))
            return

        # 1. CENTRES DE SANTE
        centre_c = CentreSante.objects.create(
            nom_centre='INP-HB Centre',
            adresse='Campus Centre, BP 1093 Yamoussoukro — Bâtiment Infirmerie Principale (24h/24)',
        )
        centre_n = CentreSante.objects.create(
            nom_centre='INP-HB Nord',
            adresse='Campus Nord, Quartier Habitat, Yamoussoukro — Pavillon Médical Nord (24h/24)',
        )

        # 2. ROLES (7 profils)
        roles_def = [
            ('ACCUEIL', ['patients:read', 'patients:write', 'visites:read', 'visites:write']),
            ('PRATICIEN', ['patients:read', 'visites:read', 'consultations:write', 'prescriptions:write', 'examens:order', 'documents:print']),
            ('LABORATOIRE', ['examens:read', 'examens:validate', 'documents:print']),
            ('PHARMACIE', ['prescriptions:read', 'prescriptions:dispense', 'medicaments:write']),
            ('CAISSE', ['caisse:read', 'prestations:write', 'documents:print']),
            ('DIRECTION', ['direction:read', 'reports:read', 'avis:read']),
            ('ADMIN', ['admin:all', 'utilisateurs:write', 'doublons:merge', 'audit:read', 'avis:read']),
        ]
        roles = {}
        for code, perms in roles_def:
            roles[code] = Role.objects.create(libelle_role=code, permissions=perms)

        # 3. UTILISATEURS (mot de passe commun démo : inphb2026)
        pw_hash = make_password('inphb2026')
        users_def = [
            ('Mme Kouassi Affoué', 'accueil.centre', 'ACCUEIL', centre_c),
            ('M. Bamba Lacina', 'accueil.nord', 'ACCUEIL', centre_n),
            ('Dr. Konan Yao (Médecin généraliste)', 'dr.konan', 'PRATICIEN', centre_c),
            ('Dr. Kouamé Bénédicte (ORL)', 'dr.kouame', 'PRATICIEN', centre_n),
            ('Dr. Traoré Seydou (Dentiste)', 'dr.traore', 'PRATICIEN', centre_c),
            ('M. Diallo Oumar (Biologiste)', 'labo.centre', 'LABORATOIRE', centre_c),
            ('Mme N\'Guessan Sylvie (Pharmacie)', 'pharma.centre', 'PHARMACIE', centre_c),
            ('M. Yéo Drissa (Agent Caisse)', 'caisse.centre', 'CAISSE', centre_c),
            ('Pr. Ouattara Awa (Directrice Médicale)', 'direction', 'DIRECTION', None),
            ('Ing. Koffi Samuel (Administrateur SI)', 'admin', 'ADMIN', None),
        ]
        users = {}
        for nom, login, role_code, centre in users_def:
            users[login] = Utilisateur.objects.create(
                nom_complet=nom,
                identifiant_connexion=login,
                mot_de_passe_hash=pw_hash,
                statut_compte='ACTIF',
                id_role=roles[role_code],
                id_centre=centre,
            )

        # 4. MEDICAMENTS (20 spécialités usuelles)
        meds_def = [
            ('Artéméther / Luméfantrine', 'Coartem 80/480 mg — Comprimé'),
            ('Paracétamol', '500 mg — Comprimé'),
            ('Paracétamol pédiatrique', '120 mg/5 ml — Sirop'),
            ('Amoxicilline', '500 mg — Gélule'),
            ('Amoxicilline / Acide clavulanique', '1 g — Sachet'),
            ('Métronidazole', '500 mg — Comprimé'),
            ('Oméprazole', '20 mg — Gélule'),
            ('Ibuprofène', '400 mg — Comprimé'),
            ('Ciprofloxacine', '500 mg — Comprimé'),
            ('Azithromycine', '500 mg — Comprimé'),
            ('Cétirizine', '10 mg — Comprimé'),
            ('Salbutamol', '100 µg — Inhalateur'),
            ('Sels de réhydratation orale (SRO)', 'Sachet 20,5 g'),
            ('Fer + Acide folique', '65 mg / 0,4 mg — Comprimé'),
            ('Amlodipine', '5 mg — Comprimé'),
            ('Metformine', '850 mg — Comprimé'),
            ('Bain de bouche Chlorhexidine', '0,12% — Flacon 200 ml'),
            ('Gouttes auriculaires Ofloxacine', '0,3% — Flacon compte-gouttes'),
            ('Vitamine C', '500 mg — Comprimé à croquer'),
            ('Phloroglucinol', '80 mg — Comprimé lyophilisé'),
        ]
        meds = [Medicament.objects.create(nom_medicament=n, forme_dosage=f) for n, f in meds_def]

        # 5. PATIENTS (toutes les 7 tranches d'âge + 5 protections sociales + étudiants/enseignants/extérieurs)
        # Note : 1 doublon intentionnel pour démontrer l'outil de fusion dans le module Admin !
        patients_def = [
            # Étudiants (15-19 et 20-24)
            dict(nom='KOUADIO', prenoms='Aya Grâce', date_naissance=date(2005, 4, 12), age=21, sexe='F', profession='Étudiante', en_cours_scolarisation=True, categorie_patient='Étudiant', type_population='Interne INP-HB', contacts='07 48 12 34 56', protection_sociale='CMU', groupe_sanguin_rhesus='O+', personne_urgence_nom_contact='Kouadio Paul — 07 08 11 22 33', matricule_ou_carte_etudiant='24INP-00412', ecole_departement_classe='ESI - STIC 2', residence_habituelle='Bouaké', residence_actuelle='Cité INP-HB Centre, Bât. C', statut_conjugal='Célibataire'),
            dict(nom='KONÉ', prenoms='Ibrahim Junior', date_naissance=date(2004, 9, 2), age=22, sexe='M', profession='Étudiant', en_cours_scolarisation=True, categorie_patient='Étudiant', type_population='Interne INP-HB', contacts='05 66 78 90 12', protection_sociale='Non Assuré', groupe_sanguin_rhesus='A+', personne_urgence_nom_contact='Koné Fatou — 05 04 55 66 77', matricule_ou_carte_etudiant='23INP-01189', ecole_departement_classe='ESMG - Mines & Géologie 3', residence_habituelle='Korhogo', residence_actuelle='Cité INP-HB Nord, Pav. 4', statut_conjugal='Célibataire'),
            dict(nom='N\'DRI', prenoms='Ange-Éric', date_naissance=date(2007, 1, 18), age=19, sexe='M', profession='Étudiant', en_cours_scolarisation=True, categorie_patient='Étudiant', type_population='Interne INP-HB', contacts='01 41 23 45 67', protection_sociale='CMU', groupe_sanguin_rhesus='B+', personne_urgence_nom_contact='N\'Dri Michel — 07 58 99 10 11', matricule_ou_carte_etudiant='25INP-02054', ecole_departement_classe='CPGE - MPSI 1', residence_habituelle='Abidjan', residence_actuelle='Cité INP-HB Centre, Bât. A', statut_conjugal='Célibataire'),
            dict(nom='ASSI', prenoms='Mariam Esther', date_naissance=date(2003, 11, 25), age=23, sexe='F', profession='Étudiante', en_cours_scolarisation=True, categorie_patient='Étudiant', type_population='Interne INP-HB', contacts='07 79 34 21 09', protection_sociale='Assurance Privée AP', groupe_sanguin_rhesus='AB+', personne_urgence_nom_contact='Assi Marc — 07 07 43 21 00', matricule_ou_carte_etudiant='22INP-00871', ecole_departement_classe='ESA - Agronomie 3', residence_habituelle='Daloa', residence_actuelle='Cité INP-HB Nord, Pav. 2', statut_conjugal='Célibataire'),
            dict(nom='DIABATÉ', prenoms='Sekou', date_naissance=date(2006, 7, 8), age=20, sexe='M', profession='Étudiant', en_cours_scolarisation=True, categorie_patient='Étudiant', type_population='Interne INP-HB', contacts='05 44 19 82 33', protection_sociale='CMU + AP', groupe_sanguin_rhesus='O-', personne_urgence_nom_contact='Diabaté Hawa — 05 01 99 88 77', matricule_ou_carte_etudiant='24INP-01532', ecole_departement_classe='ESTP - Génie Civil 2', residence_habituelle='Odienné', residence_actuelle='Cité INP-HB Centre, Bât. E', statut_conjugal='Célibataire'),
            dict(nom='GNAGNE', prenoms='Prisca Laure', date_naissance=date(2008, 3, 14), age=18, sexe='F', profession='Étudiante', en_cours_scolarisation=True, categorie_patient='Étudiant', type_population='Interne INP-HB', contacts='07 02 65 43 21', protection_sociale='CMU', groupe_sanguin_rhesus='A-', personne_urgence_nom_contact='Gnagne Jean — 07 09 12 34 00', matricule_ou_carte_etudiant='25INP-03110', ecole_departement_classe='ESCAE - Finance 1', residence_habituelle='San-Pédro', residence_actuelle='Cité INP-HB Nord, Pav. 1', statut_conjugal='Célibataire'),
            dict(nom='TOURE', prenoms='Mohamed Aziz', date_naissance=date(2002, 5, 30), age=24, sexe='M', profession='Étudiant Master', en_cours_scolarisation=True, categorie_patient='Étudiant', type_population='Interne INP-HB', contacts='07 55 88 12 90', protection_sociale='CMU', groupe_sanguin_rhesus='O+', personne_urgence_nom_contact='Touré Salimata — 05 45 23 11 09', matricule_ou_carte_etudiant='21INP-00294', ecole_departement_classe='ESI - Master Data Science & IA', residence_habituelle='Abidjan', residence_actuelle='Résidence Master, Centre', statut_conjugal='Célibataire'),
            dict(nom='ZOUHOU', prenoms='Bénédicte', date_naissance=date(2005, 8, 19), age=21, sexe='F', profession='Étudiante', en_cours_scolarisation=True, categorie_patient='Étudiant', type_population='Interne INP-HB', contacts='01 72 45 98 11', protection_sociale='Non Assuré', groupe_sanguin_rhesus='B-', personne_urgence_nom_contact='Zouhou Alain — 07 67 22 44 55', matricule_ou_carte_etudiant='24INP-00908', ecole_departement_classe='ESI - Génie Logiciel 2', residence_habituelle='Gagnoa', residence_actuelle='Cité INP-HB Centre, Bât. D', statut_conjugal='Célibataire'),
            # Doublon intentionnel pour démonstration de détection & fusion Admin
            dict(nom='KOUADIO', prenoms='Aya Grace', date_naissance=date(2005, 4, 12), age=21, sexe='F', profession='Étudiante', en_cours_scolarisation=True, categorie_patient='Étudiant', type_population='Nouveau cas', contacts='07 48 12 34 56', protection_sociale='CMU', groupe_sanguin_rhesus='O+', personne_urgence_nom_contact='', matricule_ou_carte_etudiant='', ecole_departement_classe='ESI - STIC 2', residence_habituelle='Bouaké', residence_actuelle='Cité Centre', statut_conjugal='Célibataire'),
            # Personnel (25-49 et 50+)
            dict(nom='YAO', prenoms='Koffi Bertin', date_naissance=date(1972, 2, 11), age=54, sexe='M', profession='Enseignant-Chercheur', service_personnel='Département Mathématiques-Informatique', categorie_patient='Personnel', type_population='Interne INP-HB', contacts='07 07 88 99 00', protection_sociale='CMU + AP', groupe_sanguin_rhesus='A+', personne_urgence_nom_contact='Yao Monique — 07 08 55 44 33', matricule_ou_carte_etudiant='EMP-1998-042', residence_habituelle='Yamoussoukro', residence_actuelle='Villa Enseignants, INP-HB Centre', statut_conjugal='Marié(e)'),
            dict(nom='SORO', prenoms='Kadjatou', date_naissance=date(1986, 10, 5), age=40, sexe='F', profession='Ingénieure Labo', service_personnel='Scolarité & Examens', categorie_patient='Personnel', type_population='Interne INP-HB', contacts='05 05 33 44 55', protection_sociale='Assurance Privée AP', groupe_sanguin_rhesus='O+', personne_urgence_nom_contact='Soro Lacina — 07 49 12 00 88', matricule_ou_carte_etudiant='EMP-2014-118', residence_habituelle='Yamoussoukro', residence_actuelle='Quartier Habitat, Nord', statut_conjugal='Marié(e)'),
            dict(nom='AKÉ', prenoms='Désiré Martial', date_naissance=date(1969, 6, 22), age=57, sexe='M', profession='Technicien maintenance', service_personnel='Direction des Infrastructures', categorie_patient='Personnel', type_population='Interne INP-HB', contacts='01 02 77 66 55', protection_sociale='CMU + AP', groupe_sanguin_rhesus='B+', personne_urgence_nom_contact='Aké Rose — 05 55 44 33 22', matricule_ou_carte_etudiant='EMP-2001-019', residence_habituelle='Yamoussoukro', residence_actuelle='Quartier Morofé', statut_conjugal='Marié(e)'),
            dict(nom='BLE', prenoms='Hortense', date_naissance=date(1990, 12, 3), age=36, sexe='F', profession='Secrétaire de direction', service_personnel='ESMG Administration', categorie_patient='Personnel', type_population='Interne INP-HB', contacts='07 47 21 98 54', protection_sociale='Assurance Privée AP', groupe_sanguin_rhesus='A+', personne_urgence_nom_contact='Ble Franck — 07 48 11 09 32', matricule_ou_carte_etudiant='EMP-2018-204', residence_habituelle='Yamoussoukro', residence_actuelle='Quartier 220 Logements', statut_conjugal='Marié(e)'),
            # Familles du personnel (tranches 0-4, 5-9, 10-14, 25-49)
            dict(nom='YAO', prenoms='Emmanuel Junior', date_naissance=date(2024, 2, 15), age=2, sexe='M', profession='Nourrisson', en_cours_scolarisation=False, categorie_patient='Famille du personnel', type_population='Interne INP-HB', contacts='07 07 88 99 00', protection_sociale='CMU + AP', groupe_sanguin_rhesus='O+', personne_urgence_nom_contact='Yao Koffi Bertin — 07 07 88 99 00', residence_habituelle='Yamoussoukro', residence_actuelle='Villa Enseignants, Centre', statut_conjugal='Célibataire'),
            dict(nom='SORO', prenoms='Aminata', date_naissance=date(2019, 8, 9), age=7, sexe='F', profession='Écolière', en_cours_scolarisation=True, categorie_patient='Famille du personnel', type_population='Interne INP-HB', contacts='05 05 33 44 55', protection_sociale='Assurance Privée AP', groupe_sanguin_rhesus='O+', personne_urgence_nom_contact='Soro Kadjatou — 05 05 33 44 55', ecole_departement_classe='École Primaire Habitat CE1', residence_habituelle='Yamoussoukro', residence_actuelle='Quartier Habitat, Nord', statut_conjugal='Célibataire'),
            dict(nom='AKÉ', prenoms='Chris David', date_naissance=date(2013, 5, 17), age=13, sexe='M', profession='Collégien', en_cours_scolarisation=True, categorie_patient='Famille du personnel', type_population='Interne INP-HB', contacts='01 02 77 66 55', protection_sociale='CMU', groupe_sanguin_rhesus='B+', personne_urgence_nom_contact='Aké Désiré — 01 02 77 66 55', ecole_departement_classe='Lycée Scientifique 4ème', residence_habituelle='Yamoussoukro', residence_actuelle='Quartier Morofé', statut_conjugal='Célibataire'),
            dict(nom='COULIBALY', prenoms='Nadine', date_naissance=date(1992, 3, 28), age=34, sexe='F', profession='Conjointe enseignant', categorie_patient='Famille du personnel', type_population='Interne INP-HB', contacts='07 68 90 12 45', protection_sociale='Assurance Privée AP', groupe_sanguin_rhesus='AB-', personne_urgence_nom_contact='Coulibaly Seydou — 07 09 87 65 43', residence_habituelle='Yamoussoukro', residence_actuelle='Cité Enseignants Nord', statut_conjugal='Marié(e)'),
            # Extérieurs (Indigent, Non Assuré, CMU, 0-4, 25-49, 50+)
            dict(nom='GBA', prenoms='Mathias', date_naissance=date(1964, 11, 2), age=62, sexe='M', profession='Artisan menuisier', categorie_patient='Extérieur', type_population='Extérieur', contacts='05 74 32 10 98', protection_sociale='Indigent', groupe_sanguin_rhesus='O+', personne_urgence_nom_contact='Gba Suzanne — 05 64 32 10 00', residence_habituelle='Yamoussoukro', residence_actuelle='Quartier Assabou', statut_conjugal='Veuf/Veuve'),
            dict(nom='DOSSO', prenoms='Fanta', date_naissance=date(1995, 7, 14), age=31, sexe='F', profession='Commerçante', categorie_patient='Extérieur', type_population='Extérieur', contacts='07 51 29 38 47', protection_sociale='Non Assuré', groupe_sanguin_rhesus='A+', personne_urgence_nom_contact='Dosso Moussa — 07 41 29 38 00', residence_habituelle='Yamoussoukro', residence_actuelle='Quartier Kokrenou', statut_conjugal='Marié(e)'),
            dict(nom='KOFFI', prenoms='Noël', date_naissance=date(2023, 12, 24), age=3, sexe='M', profession='Enfant', en_cours_scolarisation=False, categorie_patient='Extérieur', type_population='Extérieur', contacts='01 52 63 74 85', protection_sociale='CMU', groupe_sanguin_rhesus='Inconnu', personne_urgence_nom_contact='Koffi Adjoua — 01 52 63 74 85', residence_habituelle='Yamoussoukro', residence_actuelle='Quartier Millionnaire', statut_conjugal='Célibataire'),
            dict(nom='SANOGO', prenoms='Youssouf', date_naissance=date(1988, 9, 9), age=38, sexe='M', profession='Chauffeur VTC', categorie_patient='Extérieur', type_population='Extérieur', contacts='07 88 77 66 55', protection_sociale='CMU', groupe_sanguin_rhesus='O+', personne_urgence_nom_contact='Sanogo Awa — 05 88 77 66 11', residence_habituelle='Yamoussoukro', residence_actuelle='Quartier Dioulakro', statut_conjugal='Marié(e)'),
            dict(nom='TAHA', prenoms='Véronique', date_naissance=date(2016, 4, 3), age=10, sexe='F', profession='Écolière', en_cours_scolarisation=True, categorie_patient='Extérieur', type_population='Extérieur', contacts='07 14 25 36 47', protection_sociale='Non Assuré', groupe_sanguin_rhesus='B+', personne_urgence_nom_contact='Taha Pierre — 07 14 25 36 48', residence_habituelle='Yamoussoukro', residence_actuelle='Quartier N\'Zuessi', statut_conjugal='Célibataire'),
        ]
        patients = [Patient.objects.create(**pdata) for pdata in patients_def]

        # Helper finance
        def add_prestation(visite, nature, force_paid=True):
            cout = Decimal(str(TARIFS_PRESTATIONS[nature]))
            mode = visite.id_patient.protection_sociale
            taux = Decimal(str(TAUX_PRISE_EN_CHARGE.get(mode, 0.0)))
            part_struct = (cout * taux).quantize(Decimal('1'))
            recu = (cout - part_struct) if force_paid else Decimal('0')
            PrestationFinanciere.objects.create(
                id_visite=visite,
                nature_prestation=nature,
                cout_unitaire=cout,
                mode_prise_en_charge=mode,
                montant_recu=recu,
                part_structure=part_struct,
                date_facturation=visite.date_heure_arrivee + timedelta(minutes=45),
            )

        now = timezone.now()
        random.seed(2026)

        # 6. VISITES CLOTURÉES RÉALISTES (mois courant + mois précédent pour les graphiques Direction)
        scenarios = [
            # (patient_idx, centre, days_ago, type_visite, service, motif, diag, doc_login, meds_idx, exam_info, prestation_nature)
            (0, centre_c, 0, 'Consultant', 'Médecine Générale', 'Fièvre persistante et céphalées depuis 48h', 'Paludisme simple à Plasmodium falciparum', 'dr.konan', [0, 1], ('Parasitologie', 'TDR Paludisme', 'Positif (P. falciparum)', 15, True, True, True, 'CDIP-2026-014'), 'Consultations'),
            (1, centre_n, 1, 'Consultant', 'ORL', 'Otalgie droite intense avec écoulement', 'Otite moyenne aiguë droite', 'dr.kouame', [3, 17, 1], None, 'Consultations'),
            (2, centre_c, 1, 'Consultant', 'Odontologie / Dentiste', 'Douleur molaire inférieure gauche au chaud/froid', 'Pulpite aiguë dent 36', 'dr.traore', [4, 7, 16], None, 'Odontologie'),
            (3, centre_n, 2, 'Contrôle', 'Médecine Générale', 'Suivi post-paludisme et fatigue générale', 'Asthénie post-infectieuse en voie de résolution', 'dr.konan', [13, 18], ('Hématologie', 'NFS (Hémogramme)', 'Hb 12.1 g/dL, GB 6200 — Normal', 30, False, False, False, ''), 'Laboratoire'),
            (4, centre_c, 3, 'Consultant', 'Médecine Générale', 'Douleurs abdominales et diarrhée aqueuse', 'Gastro-entérite aiguë', 'dr.konan', [5, 12, 19], ('Parasitologie', 'KOP (Selles)', 'Présence de levures, pas de kystes', 15, False, True, False, ''), 'Consultations'),
            (9, centre_c, 4, 'Contrôle', 'Médecine Générale', 'Contrôle annuel HTA et glycémie à jeun', 'Hypertension artérielle équilibrée', 'dr.konan', [14, 15], ('Biochimie', 'Glycémie à jeun', '1.08 g/L — Normale', 15, False, False, False, ''), 'Laboratoire'),
            (10, centre_n, 5, 'Consultant', 'Médecine Générale', 'Écoulement nasal, éternuements et prurit oculaire', 'Rhinite allergique saisonnière', 'dr.kouame', [10, 1], None, 'Consultations'),
            (11, centre_c, 6, 'Soins', 'Soins Infirmiers', 'Plaie superficielle avant-bras droit (atelier)', 'Plaie simple désinfectée et suturée', 'dr.konan', [3, 1], None, 'Petite chirurgie'),
            (13, centre_c, 7, 'Consultant', 'Médecine Générale', 'Forte fièvre nocturne et refus alimentaire', 'Paludisme simple pédiatrique', 'dr.konan', [0, 2], ('Parasitologie', 'Goutte Épaisse / Frottis', 'Positif — Densité modérée', 20, True, False, False, ''), 'Urgences'),
            (14, centre_n, 8, 'Consultant', 'ORL', 'Mal de gorge et fièvre depuis 3 jours', 'Angine érythémateuse', 'dr.kouame', [3, 2], None, 'Consultations'),
            (15, centre_c, 9, 'Consultant', 'Odontologie / Dentiste', 'Carie molaire douloureuse', 'Carie dent 46 traitée', 'dr.traore', [7, 16], None, 'Odontologie'),
            (17, centre_c, 10, 'Consultant', 'Médecine Générale', 'Brûlures mictionnelles et fièvre légère', 'Infection urinaire basse probable', 'dr.konan', [8, 1], ('Bactériologie-virologie', 'ECBU + Antibiogramme', 'E. coli sensible ciprofloxacine', 40, False, True, True, 'CDIP-2026-019'), 'Laboratoire'),
            (18, centre_n, 11, 'Consultant', 'Médecine Générale', 'Épigastralgies post-prandiales récurrentes', 'Gastrite chronique non compliquée', 'dr.konan', [6, 19], ('Biochimie', 'Créatininémie / Urée', 'Créat 9 mg/L — Normal', 25, False, False, False, ''), 'Consultations'),
            (19, centre_c, 12, 'Consultant', 'Médecine Générale', 'Toux sèche et épisodes sifflants nocturnes', 'Crise d\'asthme légère contrôlée', 'dr.konan', [11], ('Hématologie', 'VS / CRP', 'CRP 8 mg/L', 15, True, False, False, ''), 'Mise en observation'),
            (20, centre_c, 14, 'Consultant', 'Laboratoire', 'Bilan préventif et dépistage volontaire', 'Bilan de dépistage négatif', 'dr.konan', [], ('Immunologie', 'Sérologie VIH (CDIP)', 'Négatif', 20, False, True, True, 'CDIP-2026-022'), 'Laboratoire'),
            (16, centre_n, 15, 'Consultant', 'Médecine Générale', 'Consultation prénatale et bilan standard', 'Suivi grossesse 2e trimestre — RAS', 'dr.konan', [13], ('Histologie', 'Frottis cervico-vaginal', 'Normal — Absence d\'atypie', 45, True, True, True, 'CDIP-2026-025'), 'Accouchement'),
            # Visites du mois précédent (pour comparaison mensuelle Direction)
            (5, centre_n, 32, 'Consultant', 'Médecine Générale', 'Fièvre et frissons après week-end', 'Paludisme simple', 'dr.konan', [0, 1], ('Parasitologie', 'TDR Paludisme', 'Positif', 15, True, False, False, ''), 'Consultations'),
            (6, centre_c, 34, 'Consultant', 'Médecine Générale', 'Fatigue avant partiels', 'Surmenage scolaire léger', 'dr.konan', [18, 1], ('Hématologie', 'Groupe Sanguin & Rhésus', 'O Rhésus Positif', 20, False, False, False, ''), 'Consultations'),
            (7, centre_c, 37, 'Consultant', 'Odontologie / Dentiste', 'Gencives sensibles et saignements', 'Gingivite débutante', 'dr.traore', [16, 1], None, 'Odontologie'),
            (12, centre_n, 40, 'Contrôle', 'Médecine Générale', 'Bilan sanguin semestriel', 'Bilan normal', 'dr.konan', [], ('Bactériologie-virologie', 'Sérologie Widal (Typhoïde)', 'Négatif', 25, False, True, True, 'CDIP-2026-008'), 'Autres'),
            (21, centre_c, 42, 'Consultant', 'Médecine Générale', 'Fièvre et toux persistante', 'Bronchite aiguë', 'dr.konan', [9, 1], ('Autres', 'Test de grossesse (BHCG)', 'Non applicable / Négatif', 15, False, False, False, ''), 'Consultations'),
        ]

        ordre_counter = {centre_c.id_centre: 0, centre_n.id_centre: 0}

        for sc in scenarios:
            p_idx, centre, days_ago, t_vis, service, motif, diag, doc_login, meds_idx, exam_info, prest_nature = sc
            ordre_counter[centre.id_centre] += 1
            patient = patients[p_idx]
            dt = now - timedelta(days=days_ago, hours=random.randint(1, 7))
            visite = Visite.objects.create(
                numero_ordre=ordre_counter[centre.id_centre],
                date_heure_arrivee=dt,
                mode_entree='Urgence' if prest_nature in ('Urgences', 'Petite chirurgie') else 'Venue directe',
                type_visite=t_vis,
                motif=motif,
                service_orientation=service,
                statut_visite='CLOTUREE',
                id_patient=patient,
                id_centre=centre,
                id_utilisateur_accueil=users['accueil.centre' if centre == centre_c else 'accueil.nord'],
            )
            consult = Consultation.objects.create(
                id_visite=visite,
                id_utilisateur_praticien=users[doc_login],
                date_consultation=dt + timedelta(minutes=20),
                antecedents_medicaux='HTA connue équilibrée' if p_idx in (9, 11) else 'Aucun antécédent majeur signalé',
                antecedents_chirurgicaux_gyneco='RAS',
                modes_de_vie='Activité sportive modérée, non fumeur',
                recherche_tuberculose='Non suspect',
                examen_physique='Examen clinique complet réalisé (constantes consignées sur le carnet papier du patient).',
                diagnostic_retenu=diag,
                autres_pathologies='',
                conseils_hygieno_dietetiques='Hydratation abondante (1,5 L/jour), repos et respect strict de la posologie.',
            )
            for midx in meds_idx:
                Prescription.objects.create(
                    id_consultation=consult,
                    id_medicament=meds[midx],
                    posologie='1 comprimé matin et soir',
                    voie_administration='Orale' if midx not in (11, 16, 17) else ('Inhalée' if midx == 11 else 'Locale'),
                    duree='3 jours' if midx == 0 else '5 jours',
                    quantite_prescrite=6 if midx == 0 else 10,
                    quantite_delivree=6 if midx == 0 else 10,
                    date_delivrance=dt + timedelta(minutes=35),
                )
            if exam_info:
                spec, t_ex, res, cot_b, milda, cdip_p, cdip_r, code_cdip = exam_info
                ExamenComplementaire.objects.create(
                    id_visite=visite,
                    specialite_labo=spec,
                    type_examen=t_ex,
                    date_examen=dt + timedelta(minutes=28),
                    resultat=res,
                    cotation_b=cot_b,
                    patient_exterieur=(patient.categorie_patient == 'Extérieur'),
                    milda=milda,
                    cdip_propose=cdip_p,
                    cdip_realise=cdip_r,
                    code_depistage_client=code_cdip,
                    id_utilisateur_labo=users['labo.centre'],
                )
            add_prestation(visite, prest_nature, force_paid=True)
            Document.objects.create(id_visite=visite, type_document='FICHE_VISITE', date_generation=dt + timedelta(minutes=40))

        # 7. VISITES EN COURS AUJOURD'HUI (pour tester immédiatement chaque rôle en bout en bout !)
        # 7a. En attente médecin (INP-HB Centre)
        v_wait_1 = Visite.objects.create(
            numero_ordre=101,
            date_heure_arrivee=now - timedelta(minutes=35),
            mode_entree='Venue directe',
            type_visite='Consultant',
            motif='Céphalées frontales et frissons depuis ce matin',
            service_orientation='Médecine Générale',
            statut_visite='EN_ATTENTE',
            id_patient=patients[6],
            id_centre=centre_c,
            id_utilisateur_accueil=users['accueil.centre'],
        )
        # 7b. En attente ORL (INP-HB Nord)
        Visite.objects.create(
            numero_ordre=102,
            date_heure_arrivee=now - timedelta(minutes=22),
            mode_entree='Venue directe',
            type_visite='Consultant',
            motif='Gêne auditive oreille gauche après baignade',
            service_orientation='ORL',
            statut_visite='EN_ATTENTE',
            id_patient=patients[3],
            id_centre=centre_n,
            id_utilisateur_accueil=users['accueil.nord'],
        )
        # 7c. En examen Laboratoire (2 examens en attente de validation)
        v_lab = Visite.objects.create(
            numero_ordre=103,
            date_heure_arrivee=now - timedelta(minutes=50),
            mode_entree='Urgence',
            type_visite='Consultant',
            motif='Fièvre élevée persistante et douleurs articulaires',
            service_orientation='Laboratoire',
            statut_visite='EN_EXAMEN',
            id_patient=patients[5],
            id_centre=centre_c,
            id_utilisateur_accueil=users['accueil.centre'],
        )
        ExamenComplementaire.objects.create(
            id_visite=v_lab,
            specialite_labo='Parasitologie',
            type_examen='TDR Paludisme',
            cotation_b=15,
            patient_exterieur=False,
            milda=True,
        )
        ExamenComplementaire.objects.create(
            id_visite=v_lab,
            specialite_labo='Biochimie',
            type_examen='Glycémie à jeun',
            cotation_b=15,
            patient_exterieur=False,
            cdip_propose=True,
        )
        # 7d. En Pharmacie (prescriptions prêtes à délivrer)
        v_pharma = Visite.objects.create(
            numero_ordre=104,
            date_heure_arrivee=now - timedelta(minutes=65),
            mode_entree='Venue directe',
            type_visite='Consultant',
            motif='Syndrome grippal et toux productive',
            service_orientation='Médecine Générale',
            statut_visite='EN_PHARMACIE',
            id_patient=patients[7],
            id_centre=centre_c,
            id_utilisateur_accueil=users['accueil.centre'],
        )
        c_pharma = Consultation.objects.create(
            id_visite=v_pharma,
            id_utilisateur_praticien=users['dr.konan'],
            date_consultation=now - timedelta(minutes=40),
            diagnostic_retenu='Syndrome grippal viral aigu',
            examen_physique='Auscultation pulmonaire claire, gorge légèrement érythémateuse.',
            conseils_hygieno_dietetiques='Repos 48h, boissons chaudes et lavage des mains.',
        )
        Prescription.objects.create(
            id_consultation=c_pharma, id_medicament=meds[1],
            posologie='1 comprimé 3 fois/jour', voie_administration='Orale', duree='5 jours', quantite_prescrite=15,
        )
        Prescription.objects.create(
            id_consultation=c_pharma, id_medicament=meds[18],
            posologie='1 comprimé le matin', voie_administration='Orale', duree='10 jours', quantite_prescrite=10,
        )
        # 7e. En Caisse (prête à encaisser — zéro donnée médicale exposée côté Caisse !)
        v_caisse = Visite.objects.create(
            numero_ordre=105,
            date_heure_arrivee=now - timedelta(minutes=80),
            mode_entree='Venue directe',
            type_visite='Consultant',
            motif='Consultation médecine générale',
            service_orientation='Médecine Générale',
            statut_visite='EN_CAISSE',
            id_patient=patients[4],
            id_centre=centre_c,
            id_utilisateur_accueil=users['accueil.centre'],
        )
        c_caisse = Consultation.objects.create(
            id_visite=v_caisse,
            id_utilisateur_praticien=users['dr.konan'],
            date_consultation=now - timedelta(minutes=55),
            diagnostic_retenu='Céphalées de tension',
            examen_physique='Examen neurologique normal.',
        )
        Prescription.objects.create(
            id_consultation=c_caisse, id_medicament=meds[1],
            posologie='1 cp si douleur', voie_administration='Orale', duree='3 jours',
            quantite_prescrite=10, quantite_delivree=10, date_delivrance=now - timedelta(minutes=30),
        )

        # 8. AVIS PATIENTS (strictement anonymes)
        avis_samples = [
            (centre_c, 5, 'Accueil très chaleureux et prise en charge rapide avant mon cours à l\'ESI.'),
            (centre_c, 4, 'Le médecin a pris le temps d\'expliquer l\'ordonnance clairement. Merci à toute l\'équipe.'),
            (centre_n, 5, 'Service ORL irréprochable, presque aucune attente.'),
            (centre_c, 4, 'Laboratoire très propre et résultats communiqués dans l\'heure.'),
            (centre_n, 3, 'Bonne prise en charge, mais un peu d\'attente à la pharmacie le lundi matin.'),
            (centre_c, 5, 'La facturation avec la CMU s\'est faite en quelques secondes, très pratique.'),
            (centre_n, 4, 'Personnel attentif et respectueux de la confidentialité.'),
            (centre_c, 5, 'Merci pour le billet d\'absence délivré rapidement pour ma scolarité.'),
            (centre_c, 4, 'Bon suivi médical pour les enfants du personnel.'),
            (centre_n, 4, 'Équipe professionnelle et à l\'écoute.'),
        ]
        for idx, (c, note, txt) in enumerate(avis_samples):
            AvisPatient.objects.create(
                id_centre=c,
                note_satisfaction=note,
                commentaire=txt,
                date_avis=now - timedelta(days=idx * 2 + 1),
            )

        log_audit('INITIALISATION_DEMO', users['admin'], cible='Base INP-HB Santé', details='Jeu de données multi-centres (Centre & Nord) initialisé — 12 tables MLDR conformes.')

        self.stdout.write(self.style.SUCCESS(
            f'OK — {CentreSante.objects.count()} centres, {Role.objects.count()} rôles, '
            f'{Utilisateur.objects.count()} utilisateurs, {Patient.objects.count()} patients, '
            f'{Visite.objects.count()} visites, {ExamenComplementaire.objects.count()} examens, '
            f'{Prescription.objects.count()} prescriptions, {PrestationFinanciere.objects.count()} prestations, '
            f'{AvisPatient.objects.count()} avis anonymes.'
        ))
