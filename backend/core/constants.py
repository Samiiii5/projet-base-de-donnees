"""
Listes de valeurs contrôlées et règles métier officielles
du Centre Médical de l'INP-HB (Sites Centre et Nord).
"""

# 7 tranches d'âge réglementaires du rapport mensuel
TRANCHES_AGE = [
    ('0-4', '0–4 ans'),
    ('5-9', '5–9 ans'),
    ('10-14', '10–14 ans'),
    ('15-19', '15–19 ans'),
    ('20-24', '20–24 ans'),
    ('25-49', '25–49 ans'),
    ('50+', '50 ans et plus'),
]


def calculer_tranche_age(age: int) -> str:
    """Calcule automatiquement la tranche d'âge officielle parmi les 7 valeurs contrôlées."""
    if age is None:
        return '20-24'
    age = max(0, int(age))
    if age <= 4:
        return '0-4'
    if age <= 9:
        return '5-9'
    if age <= 14:
        return '10-14'
    if age <= 19:
        return '15-19'
    if age <= 24:
        return '20-24'
    if age <= 49:
        return '25-49'
    return '50+'


PROTECTIONS_SOCIALES = [
    'Non Assuré',
    'CMU',
    'Assurance Privée AP',
    'CMU + AP',
    'Indigent',
]

TYPES_VISITE = [
    'Consultant',
    'Contrôle',
    'Soins',
]

MODES_ENTREE = [
    'Venue directe',
    'Urgence',
    'Référé',
    'Rendez-vous',
]

SERVICES_ORIENTATION = [
    'Médecine Générale',
    'ORL',
    'Odontologie / Dentiste',
    'Laboratoire',
    'Soins Infirmiers',
]

STATUTS_VISITE = [
    'EN_ATTENTE',
    'EN_CONSULTATION',
    'EN_EXAMEN',
    'EN_PHARMACIE',
    'EN_CAISSE',
    'CLOTUREE',
]

CATEGORIES_PATIENT = [
    'Étudiant',
    'Personnel',
    'Famille du personnel',
    'Extérieur',
]

TYPES_POPULATION = [
    'Nouveau cas',
    'Ancien cas',
    'Interne INP-HB',
    'Extérieur',
]

SEXES = ['M', 'F']

GROUPES_SANGUINS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Inconnu']

STATUTS_CONJUGAUX = ['Célibataire', 'Marié(e)', 'Veuf/Veuve', 'Divorcé(e)']

SPECIALITES_LABO = [
    'Hématologie',
    'Biochimie',
    'Bactériologie-virologie',
    'Parasitologie',
    'Immunologie',
    'Histologie',
    'Autres',
]

RECHERCHE_TUBERCULOSE = [
    'Non suspect',
    'Suspect - Toux > 2 semaines',
    'Référé CDT',
    'Négatif',
    'Positif',
]

VOIES_ADMINISTRATION = [
    'Orale',
    'IV',
    'IM',
    'Locale',
    'Inhalée',
    'Ophtalmique',
    'Auriculaire',
    'Sublinguale',
]

NATURES_PRESTATION = [
    'Consultations',
    'Accouchement',
    'Urgences',
    'Mise en observation',
    'Laboratoire',
    'Odontologie',
    'Petite chirurgie',
    'Autres',
]

TYPES_DOCUMENT = [
    'FICHE_VISITE',
    'RESULTATS_EXAMENS',
    'BILLET_ABSENCE',
    'ORDONNANCE',
    'RECU_CAISSE',
]

# Rôles stricts (7 profils)
ROLES_CODES = {
    'ACCUEIL': 'Accueil / Aide-soignant',
    'PRATICIEN': 'Médecin / ORL / Dentiste',
    'LABORATOIRE': 'Laboratoire',
    'PHARMACIE': 'Pharmacie',
    'CAISSE': 'Caisse / Agent administratif',
    'DIRECTION': 'Direction / Responsable',
    'ADMIN': 'Administrateur',
}

# Barème indicatif (FCFA) pour pré-remplissage côté Caisse
TARIFS_PRESTATIONS = {
    'Consultations': 1000,
    'Accouchement': 5000,
    'Urgences': 2000,
    'Mise en observation': 3000,
    'Laboratoire': 1500,
    'Odontologie': 2500,
    'Petite chirurgie': 4000,
    'Autres': 1000,
}

# Taux de prise en charge (part structure en %)
# Indigent : 100% part structure (0 FCFA patient)
# CMU : 70% structure, 30% patient
# Assurance Privée AP : 80% structure, 20% patient
# CMU + AP : 95% structure, 5% patient
# Non Assuré : 0% structure, 100% patient
TAUX_PRISE_EN_CHARGE = {
    'Non Assuré': 0.0,
    'CMU': 0.70,
    'Assurance Privée AP': 0.80,
    'CMU + AP': 0.95,
    'Indigent': 1.00,
}

# Valeur unitaire indicative d'un acte B de laboratoire (FCFA) pour le Tableau 42
VALEUR_B_FCFA = 100

# Examens fréquents avec spécialité et cotation B indicative
CATALOGUE_EXAMENS = [
    {'type_examen': 'TDR Paludisme', 'specialite_labo': 'Parasitologie', 'cotation_b': 15},
    {'type_examen': 'Goutte Épaisse / Frottis', 'specialite_labo': 'Parasitologie', 'cotation_b': 20},
    {'type_examen': 'KOP (Selles)', 'specialite_labo': 'Parasitologie', 'cotation_b': 15},
    {'type_examen': 'NFS (Hémogramme)', 'specialite_labo': 'Hématologie', 'cotation_b': 30},
    {'type_examen': 'Groupe Sanguin & Rhésus', 'specialite_labo': 'Hématologie', 'cotation_b': 20},
    {'type_examen': 'VS / CRP', 'specialite_labo': 'Hématologie', 'cotation_b': 15},
    {'type_examen': 'Glycémie à jeun', 'specialite_labo': 'Biochimie', 'cotation_b': 15},
    {'type_examen': 'Créatininémie / Urée', 'specialite_labo': 'Biochimie', 'cotation_b': 25},
    {'type_examen': 'Bilan hépatique (ASAT/ALAT)', 'specialite_labo': 'Biochimie', 'cotation_b': 35},
    {'type_examen': 'ECBU + Antibiogramme', 'specialite_labo': 'Bactériologie-virologie', 'cotation_b': 40},
    {'type_examen': 'Sérologie Widal (Typhoïde)', 'specialite_labo': 'Bactériologie-virologie', 'cotation_b': 25},
    {'type_examen': 'Sérologie VIH (CDIP)', 'specialite_labo': 'Immunologie', 'cotation_b': 20},
    {'type_examen': 'AgHBs (Hépatite B)', 'specialite_labo': 'Immunologie', 'cotation_b': 25},
    {'type_examen': 'Frottis cervico-vaginal', 'specialite_labo': 'Histologie', 'cotation_b': 45},
    {'type_examen': 'Test de grossesse (BHCG)', 'specialite_labo': 'Autres', 'cotation_b': 15},
]
