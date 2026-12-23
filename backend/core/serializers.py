"""
Sérialiseurs DRF avec cloisonnement strict par rôle :
- Caisse : AUCUN champ médical (ni motif, ni diagnostic, ni examen, ni prescription).
- Accueil : données administratives + orientation (pas de diagnostic, pas d'examen clinique).
- Pharmacie : identité patient + Conduite à tenir (prescriptions uniquement, sans diagnostic).
- Laboratoire : identité patient + examens complémentaires (sans diagnostic ni prescription).
- Praticien : accès clinique complet.
"""

from rest_framework import serializers
from .models import (
    CentreSante,
    Role,
    Utilisateur,
    AvisPatient,
    Patient,
    Visite,
    Document,
    Consultation,
    ExamenComplementaire,
    Medicament,
    Prescription,
    PrestationFinanciere,
)
from .constants import calculer_tranche_age


class CentreSanteSerializer(serializers.ModelSerializer):
    class Meta:
        model = CentreSante
        fields = ['id_centre', 'nom_centre', 'adresse']


class RoleSerializer(serializers.ModelSerializer):
    class Meta:
        model = Role
        fields = ['id_role', 'libelle_role', 'permissions']


class UtilisateurPublicSerializer(serializers.ModelSerializer):
    role = serializers.CharField(source='id_role.libelle_role', read_only=True)
    permissions = serializers.JSONField(source='id_role.permissions', read_only=True)
    nom_centre = serializers.CharField(source='id_centre.nom_centre', read_only=True, default='Multi-centres')

    class Meta:
        model = Utilisateur
        fields = [
            'id_utilisateur',
            'nom_complet',
            'identifiant_connexion',
            'statut_compte',
            'id_role',
            'role',
            'permissions',
            'id_centre',
            'nom_centre',
        ]


class AvisPatientSerializer(serializers.ModelSerializer):
    nom_centre = serializers.CharField(source='id_centre.nom_centre', read_only=True)

    class Meta:
        model = AvisPatient
        fields = ['id_avis', 'note_satisfaction', 'commentaire', 'date_avis', 'id_centre', 'nom_centre']
        read_only_fields = ['id_avis', 'date_avis']

    def validate_note_satisfaction(self, value):
        if value < 1 or value > 5:
            raise serializers.ValidationError('La note de satisfaction doit être comprise entre 1 et 5.')
        return value


class PatientSerializer(serializers.ModelSerializer):
    code_dossier = serializers.CharField(read_only=True)
    nb_visites = serializers.IntegerField(read_only=True, required=False)

    class Meta:
        model = Patient
        fields = [
            'id_patient',
            'code_dossier',
            'nom',
            'prenoms',
            'date_naissance',
            'age',
            'tranche_age',
            'sexe',
            'profession',
            'service_personnel',
            'en_cours_scolarisation',
            'nationalite',
            'residence_habituelle',
            'residence_actuelle',
            'statut_conjugal',
            'categorie_patient',
            'type_population',
            'contacts',
            'protection_sociale',
            'groupe_sanguin_rhesus',
            'personne_urgence_nom_contact',
            'matricule_ou_carte_etudiant',
            'ecole_departement_classe',
            'nb_visites',
        ]
        read_only_fields = ['id_patient', 'code_dossier', 'tranche_age', 'nb_visites']

    def validate(self, attrs):
        age = attrs.get('age', getattr(self.instance, 'age', 0))
        attrs['tranche_age'] = calculer_tranche_age(age)
        return attrs


class PatientAdminMinimalSerializer(serializers.ModelSerializer):
    """Identité administrative strictement minimale (Caisse, Pharmacie, Labo)."""
    code_dossier = serializers.CharField(read_only=True)

    class Meta:
        model = Patient
        fields = [
            'id_patient',
            'code_dossier',
            'nom',
            'prenoms',
            'age',
            'tranche_age',
            'sexe',
            'categorie_patient',
            'protection_sociale',
            'matricule_ou_carte_etudiant',
            'ecole_departement_classe',
            'contacts',
        ]


class MedicamentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Medicament
        fields = ['id_medicament', 'nom_medicament', 'forme_dosage']


class DocumentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Document
        fields = ['id_document', 'type_document', 'date_generation', 'id_visite']
        read_only_fields = ['id_document', 'date_generation']


class VisiteAccueilSerializer(serializers.ModelSerializer):
    patient = PatientSerializer(source='id_patient', read_only=True)
    nom_centre = serializers.CharField(source='id_centre.nom_centre', read_only=True)
    agent_accueil = serializers.CharField(source='id_utilisateur_accueil.nom_complet', read_only=True)
    has_consultation = serializers.SerializerMethodField()
    has_examens_pending = serializers.SerializerMethodField()
    has_examens_done = serializers.SerializerMethodField()
    has_prescriptions_pending = serializers.SerializerMethodField()
    has_prestations = serializers.SerializerMethodField()

    class Meta:
        model = Visite
        fields = [
            'id_visite',
            'numero_ordre',
            'date_heure_arrivee',
            'mode_entree',
            'type_visite',
            'motif',
            'service_orientation',
            'statut_visite',
            'id_patient',
            'patient',
            'id_centre',
            'nom_centre',
            'id_utilisateur_accueil',
            'agent_accueil',
            'has_consultation',
            'has_examens_pending',
            'has_examens_done',
            'has_prescriptions_pending',
            'has_prestations',
        ]
        read_only_fields = ['id_visite', 'numero_ordre', 'date_heure_arrivee', 'id_utilisateur_accueil']

    def get_has_consultation(self, obj):
        return hasattr(obj, 'consultation')

    def get_has_examens_pending(self, obj):
        return obj.examens.filter(id_utilisateur_labo__isnull=True).exists()

    def get_has_examens_done(self, obj):
        return obj.examens.filter(id_utilisateur_labo__isnull=False).exists()

    def get_has_prescriptions_pending(self, obj):
        if not hasattr(obj, 'consultation'):
            return False
        return obj.consultation.prescriptions.filter(date_delivrance__isnull=True).exists()

    def get_has_prestations(self, obj):
        return obj.prestations.exists()


class VisiteCaisseSerializer(serializers.ModelSerializer):
    """Sérialiseur CLOISONNÉ pour la Caisse : aucun motif médical, aucun diagnostic, aucun résultat clinique."""
    patient = PatientAdminMinimalSerializer(source='id_patient', read_only=True)
    nom_centre = serializers.CharField(source='id_centre.nom_centre', read_only=True)
    nb_examens = serializers.SerializerMethodField()
    has_consultation = serializers.SerializerMethodField()
    total_facture = serializers.SerializerMethodField()
    total_recu = serializers.SerializerMethodField()
    total_part_structure = serializers.SerializerMethodField()
    prestations = serializers.SerializerMethodField()

    class Meta:
        model = Visite
        fields = [
            'id_visite',
            'numero_ordre',
            'date_heure_arrivee',
            'mode_entree',
            'type_visite',
            'service_orientation',
            'statut_visite',
            'id_centre',
            'nom_centre',
            'patient',
            'nb_examens',
            'has_consultation',
            'total_facture',
            'total_recu',
            'total_part_structure',
            'prestations',
        ]

    def get_nb_examens(self, obj):
        return obj.examens.count()

    def get_has_consultation(self, obj):
        return hasattr(obj, 'consultation')

    def get_total_facture(self, obj):
        return int(sum(p.cout_unitaire for p in obj.prestations.all()))

    def get_total_recu(self, obj):
        return int(sum(p.montant_recu for p in obj.prestations.all()))

    def get_total_part_structure(self, obj):
        return int(sum(p.part_structure for p in obj.prestations.all()))

    def get_prestations(self, obj):
        return PrestationFinanciereSerializer(obj.prestations.all(), many=True).data


class PrescriptionSerializer(serializers.ModelSerializer):
    nom_medicament = serializers.CharField(source='id_medicament.nom_medicament', read_only=True)
    forme_dosage = serializers.CharField(source='id_medicament.forme_dosage', read_only=True)

    class Meta:
        model = Prescription
        fields = [
            'id',
            'id_consultation',
            'id_medicament',
            'nom_medicament',
            'forme_dosage',
            'posologie',
            'voie_administration',
            'duree',
            'quantite_prescrite',
            'quantite_delivree',
            'date_delivrance',
        ]


class PrescriptionPharmacieSerializer(serializers.ModelSerializer):
    """Sérialiseur CLOISONNÉ pour la Pharmacie : uniquement la Conduite à tenir (sans diagnostic)."""
    nom_medicament = serializers.CharField(source='id_medicament.nom_medicament', read_only=True)
    forme_dosage = serializers.CharField(source='id_medicament.forme_dosage', read_only=True)
    patient = PatientAdminMinimalSerializer(source='id_consultation.id_visite.id_patient', read_only=True)
    id_visite = serializers.IntegerField(source='id_consultation.id_visite.id_visite', read_only=True)
    numero_ordre = serializers.IntegerField(source='id_consultation.id_visite.numero_ordre', read_only=True)
    nom_centre = serializers.CharField(source='id_consultation.id_visite.id_centre.nom_centre', read_only=True)
    id_centre = serializers.IntegerField(source='id_consultation.id_visite.id_centre_id', read_only=True)
    date_prescription = serializers.DateTimeField(source='id_consultation.date_consultation', read_only=True)
    prescripteur = serializers.CharField(source='id_consultation.id_utilisateur_praticien.nom_complet', read_only=True)

    class Meta:
        model = Prescription
        fields = [
            'id',
            'id_consultation',
            'id_visite',
            'numero_ordre',
            'id_centre',
            'nom_centre',
            'date_prescription',
            'prescripteur',
            'patient',
            'id_medicament',
            'nom_medicament',
            'forme_dosage',
            'posologie',
            'voie_administration',
            'duree',
            'quantite_prescrite',
            'quantite_delivree',
            'date_delivrance',
        ]


class ExamenComplementaireSerializer(serializers.ModelSerializer):
    patient = PatientAdminMinimalSerializer(source='id_visite.id_patient', read_only=True)
    numero_ordre = serializers.IntegerField(source='id_visite.numero_ordre', read_only=True)
    id_centre = serializers.IntegerField(source='id_visite.id_centre_id', read_only=True)
    nom_centre = serializers.CharField(source='id_visite.id_centre.nom_centre', read_only=True)
    date_arrivee_visite = serializers.DateTimeField(source='id_visite.date_heure_arrivee', read_only=True)
    technicien_labo = serializers.CharField(source='id_utilisateur_labo.nom_complet', read_only=True, default=None)

    class Meta:
        model = ExamenComplementaire
        fields = [
            'id_examen',
            'id_visite',
            'numero_ordre',
            'id_centre',
            'nom_centre',
            'date_arrivee_visite',
            'patient',
            'specialite_labo',
            'type_examen',
            'date_examen',
            'resultat',
            'cotation_b',
            'patient_exterieur',
            'milda',
            'cdip_propose',
            'cdip_realise',
            'code_depistage_client',
            'piece_jointe_url',
            'id_utilisateur_labo',
            'technicien_labo',
        ]


class ConsultationSerializer(serializers.ModelSerializer):
    praticien = serializers.CharField(source='id_utilisateur_praticien.nom_complet', read_only=True)
    prescriptions = PrescriptionSerializer(many=True, read_only=True)

    class Meta:
        model = Consultation
        fields = [
            'id_consultation',
            'id_visite',
            'id_utilisateur_praticien',
            'praticien',
            'date_consultation',
            'antecedents_medicaux',
            'antecedents_chirurgicaux_gyneco',
            'modes_de_vie',
            'recherche_tuberculose',
            'examen_physique',
            'diagnostic_retenu',
            'autres_pathologies',
            'conseils_hygieno_dietetiques',
            'prescriptions',
        ]
        read_only_fields = ['id_consultation', 'id_utilisateur_praticien', 'date_consultation']


class PrestationFinanciereSerializer(serializers.ModelSerializer):
    patient = PatientAdminMinimalSerializer(source='id_visite.id_patient', read_only=True)
    numero_ordre = serializers.IntegerField(source='id_visite.numero_ordre', read_only=True)
    nom_centre = serializers.CharField(source='id_visite.id_centre.nom_centre', read_only=True)
    id_centre = serializers.IntegerField(source='id_visite.id_centre_id', read_only=True)

    class Meta:
        model = PrestationFinanciere
        fields = [
            'id_prestation',
            'id_visite',
            'numero_ordre',
            'id_centre',
            'nom_centre',
            'patient',
            'nature_prestation',
            'cout_unitaire',
            'mode_prise_en_charge',
            'montant_recu',
            'part_structure',
            'date_facturation',
        ]
        read_only_fields = ['id_prestation', 'date_facturation']
