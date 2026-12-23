"""
Schéma relationnel strict — MLDR figé à 12 tables exactes
Centre Médical de l'INP-HB (Sites Centre et Nord).

Règles métier respectées :
- Aucun champ de constantes physiques (température, poids, tension artérielle) en base.
- Cloisonnement par rôle et identifiant unique `id_patient` (jamais la date de naissance seule).
- AVIS_PATIENT strictement anonyme (aucune clé étrangère vers PATIENT).
- CONSULTATION en relation 1:1 UNIQUE avec VISITE.
- PRESCRIPTION unique par couple (id_consultation, id_medicament).
"""

from django.db import models
from django.utils import timezone
from .constants import calculer_tranche_age


# 1. CENTRE_SANTE
class CentreSante(models.Model):
    id_centre = models.AutoField(primary_key=True)
    nom_centre = models.CharField(max_length=120, unique=True)
    adresse = models.TextField(blank=True)

    class Meta:
        db_table = 'centre_sante'
        verbose_name = 'Centre de santé'
        verbose_name_plural = 'Centres de santé'
        ordering = ['id_centre']

    def __str__(self):
        return self.nom_centre


# 2. ROLE
class Role(models.Model):
    id_role = models.AutoField(primary_key=True)
    libelle_role = models.CharField(max_length=80, unique=True)
    permissions = models.JSONField(default=list)

    class Meta:
        db_table = 'role'
        verbose_name = 'Rôle'
        verbose_name_plural = 'Rôles'
        ordering = ['id_role']

    def __str__(self):
        return self.libelle_role


# 3. UTILISATEUR
class Utilisateur(models.Model):
    STATUT_CHOICES = [
        ('ACTIF', 'Actif'),
        ('INACTIF', 'Inactif'),
        ('SUSPENDU', 'Suspendu'),
    ]

    id_utilisateur = models.AutoField(primary_key=True)
    nom_complet = models.CharField(max_length=150)
    identifiant_connexion = models.CharField(max_length=80, unique=True)
    mot_de_passe_hash = models.CharField(max_length=255)
    statut_compte = models.CharField(max_length=20, choices=STATUT_CHOICES, default='ACTIF')
    id_role = models.ForeignKey(
        Role,
        on_delete=models.PROTECT,
        db_column='id_role',
        related_name='utilisateurs',
    )
    id_centre = models.ForeignKey(
        CentreSante,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        db_column='id_centre',
        related_name='utilisateurs',
    )

    class Meta:
        db_table = 'utilisateur'
        verbose_name = 'Utilisateur'
        verbose_name_plural = 'Utilisateurs'
        ordering = ['id_utilisateur']

    @property
    def is_authenticated(self):
        return True

    @property
    def is_active(self):
        return self.statut_compte == 'ACTIF'

    @property
    def role_code(self):
        return self.id_role.libelle_role if self.id_role_id else ''

    def __str__(self):
        return f'{self.nom_complet} ({self.identifiant_connexion})'


# 4. AVIS_PATIENT (strictement anonyme — aucune FK vers PATIENT)
class AvisPatient(models.Model):
    id_avis = models.AutoField(primary_key=True)
    note_satisfaction = models.PositiveSmallIntegerField()
    commentaire = models.TextField(blank=True)
    date_avis = models.DateTimeField(default=timezone.now)
    id_centre = models.ForeignKey(
        CentreSante,
        on_delete=models.PROTECT,
        db_column='id_centre',
        related_name='avis_patients',
    )

    class Meta:
        db_table = 'avis_patient'
        verbose_name = 'Avis patient'
        verbose_name_plural = 'Avis patients'
        ordering = ['-date_avis']

    def __str__(self):
        return f'Avis {self.note_satisfaction}/5 — {self.id_centre}'


# 5. PATIENT (AUCUN champ de constantes physiques : température, poids, tension restent sur le carnet papier)
class Patient(models.Model):
    id_patient = models.AutoField(primary_key=True)
    nom = models.CharField(max_length=100)
    prenoms = models.CharField(max_length=150)
    date_naissance = models.DateField(null=True, blank=True)
    age = models.PositiveIntegerField()
    tranche_age = models.CharField(max_length=20)
    sexe = models.CharField(max_length=10)
    profession = models.CharField(max_length=120, blank=True)
    service_personnel = models.CharField(max_length=150, blank=True)
    en_cours_scolarisation = models.BooleanField(default=False)
    nationalite = models.CharField(max_length=80, default='Ivoirienne')
    residence_habituelle = models.CharField(max_length=180, blank=True)
    residence_actuelle = models.CharField(max_length=180, blank=True)
    statut_conjugal = models.CharField(max_length=40, blank=True)
    categorie_patient = models.CharField(max_length=60)
    type_population = models.CharField(max_length=60, blank=True)
    contacts = models.CharField(max_length=120, blank=True)
    protection_sociale = models.CharField(max_length=60, default='Non Assuré')
    groupe_sanguin_rhesus = models.CharField(max_length=15, blank=True)
    personne_urgence_nom_contact = models.CharField(max_length=200, blank=True)
    matricule_ou_carte_etudiant = models.CharField(max_length=80, blank=True)
    ecole_departement_classe = models.CharField(max_length=150, blank=True)

    class Meta:
        db_table = 'patient'
        verbose_name = 'Patient'
        verbose_name_plural = 'Patients'
        ordering = ['nom', 'prenoms']
        indexes = [
            models.Index(fields=['nom', 'prenoms'], name='idx_patient_nom_prenoms'),
            models.Index(fields=['matricule_ou_carte_etudiant'], name='idx_patient_matricule'),
            models.Index(fields=['tranche_age'], name='idx_patient_tranche_age'),
        ]

    def save(self, *args, **kwargs):
        if self.date_naissance and (self.age is None or self.age == 0):
            today = timezone.localdate()
            years = today.year - self.date_naissance.year - (
                (today.month, today.day) < (self.date_naissance.month, self.date_naissance.day)
            )
            self.age = max(0, years)
        self.tranche_age = calculer_tranche_age(self.age)
        super().save(*args, **kwargs)

    @property
    def code_dossier(self):
        return f'PAT-{self.id_patient:04d}'

    def __str__(self):
        return f'{self.code_dossier} — {self.nom} {self.prenoms}'


# 6. VISITE
class Visite(models.Model):
    id_visite = models.AutoField(primary_key=True)
    numero_ordre = models.PositiveIntegerField()
    date_heure_arrivee = models.DateTimeField(default=timezone.now)
    mode_entree = models.CharField(max_length=60, default='Venue directe')
    type_visite = models.CharField(max_length=40, default='Consultant')
    motif = models.TextField()
    service_orientation = models.CharField(max_length=80)
    statut_visite = models.CharField(max_length=40, default='EN_ATTENTE')
    id_patient = models.ForeignKey(
        Patient,
        on_delete=models.CASCADE,
        db_column='id_patient',
        related_name='visites',
    )
    id_centre = models.ForeignKey(
        CentreSante,
        on_delete=models.PROTECT,
        db_column='id_centre',
        related_name='visites',
    )
    id_utilisateur_accueil = models.ForeignKey(
        Utilisateur,
        on_delete=models.PROTECT,
        db_column='id_utilisateur_accueil',
        related_name='visites_accueillies',
    )

    class Meta:
        db_table = 'visite'
        verbose_name = 'Visite'
        verbose_name_plural = 'Visites'
        ordering = ['-date_heure_arrivee']
        indexes = [
            models.Index(fields=['date_heure_arrivee', 'id_centre'], name='idx_visite_date_centre'),
            models.Index(fields=['statut_visite'], name='idx_visite_statut'),
        ]

    def __str__(self):
        return f'Visite #{self.numero_ordre} — {self.id_patient.nom} ({self.id_centre})'


# 7. DOCUMENT
class Document(models.Model):
    id_document = models.AutoField(primary_key=True)
    type_document = models.CharField(max_length=60)
    date_generation = models.DateTimeField(default=timezone.now)
    id_visite = models.ForeignKey(
        Visite,
        on_delete=models.CASCADE,
        db_column='id_visite',
        related_name='documents',
    )

    class Meta:
        db_table = 'document'
        verbose_name = 'Document'
        verbose_name_plural = 'Documents'
        ordering = ['-date_generation']

    def __str__(self):
        return f'{self.type_document} (Visite #{self.id_visite_id})'


# 8. CONSULTATION (FK UNIQUE sur id_visite)
class Consultation(models.Model):
    id_consultation = models.AutoField(primary_key=True)
    date_consultation = models.DateTimeField(default=timezone.now)
    antecedents_medicaux = models.TextField(blank=True)
    antecedents_chirurgicaux_gyneco = models.TextField(blank=True)
    modes_de_vie = models.TextField(blank=True)
    recherche_tuberculose = models.CharField(max_length=80, blank=True, default='Non suspect')
    examen_physique = models.TextField(blank=True)
    diagnostic_retenu = models.CharField(max_length=255, blank=True)
    autres_pathologies = models.TextField(blank=True)
    conseils_hygieno_dietetiques = models.TextField(blank=True)
    id_visite = models.OneToOneField(
        Visite,
        on_delete=models.CASCADE,
        db_column='id_visite',
        related_name='consultation',
    )
    id_utilisateur_praticien = models.ForeignKey(
        Utilisateur,
        on_delete=models.PROTECT,
        db_column='id_utilisateur_praticien',
        related_name='consultations',
    )

    class Meta:
        db_table = 'consultation'
        verbose_name = 'Consultation'
        verbose_name_plural = 'Consultations'
        ordering = ['-date_consultation']

    def __str__(self):
        return f'Consultation #{self.id_consultation} (Visite #{self.id_visite_id})'


# 9. EXAMEN_COMPLEMENTAIRE
class ExamenComplementaire(models.Model):
    id_examen = models.AutoField(primary_key=True)
    specialite_labo = models.CharField(max_length=80)
    type_examen = models.CharField(max_length=150)
    date_examen = models.DateTimeField(null=True, blank=True)
    resultat = models.TextField(blank=True)
    cotation_b = models.PositiveIntegerField(default=0)
    patient_exterieur = models.BooleanField(default=False)
    milda = models.BooleanField(default=False)
    cdip_propose = models.BooleanField(default=False)
    cdip_realise = models.BooleanField(default=False)
    code_depistage_client = models.CharField(max_length=80, blank=True)
    piece_jointe_url = models.CharField(max_length=300, blank=True)
    id_visite = models.ForeignKey(
        Visite,
        on_delete=models.CASCADE,
        db_column='id_visite',
        related_name='examens',
    )
    id_utilisateur_labo = models.ForeignKey(
        Utilisateur,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        db_column='id_utilisateur_labo',
        related_name='examens_realises',
    )

    class Meta:
        db_table = 'examen_complementaire'
        verbose_name = 'Examen complémentaire'
        verbose_name_plural = 'Examens complémentaires'
        ordering = ['-id_examen']

    def __str__(self):
        return f'{self.type_examen} ({self.specialite_labo})'


# 10. MEDICAMENT
class Medicament(models.Model):
    id_medicament = models.AutoField(primary_key=True)
    nom_medicament = models.CharField(max_length=150, unique=True)
    forme_dosage = models.CharField(max_length=120)

    class Meta:
        db_table = 'medicament'
        verbose_name = 'Médicament'
        verbose_name_plural = 'Médicaments'
        ordering = ['nom_medicament']

    def __str__(self):
        return f'{self.nom_medicament} — {self.forme_dosage}'


# 11. PRESCRIPTION (unicité logique id_consultation + id_medicament)
class Prescription(models.Model):
    id_consultation = models.ForeignKey(
        Consultation,
        on_delete=models.CASCADE,
        db_column='id_consultation',
        related_name='prescriptions',
    )
    id_medicament = models.ForeignKey(
        Medicament,
        on_delete=models.PROTECT,
        db_column='id_medicament',
        related_name='prescriptions',
    )
    posologie = models.CharField(max_length=150)
    voie_administration = models.CharField(max_length=50, default='Orale')
    duree = models.CharField(max_length=60)
    quantite_prescrite = models.PositiveIntegerField(default=1)
    quantite_delivree = models.PositiveIntegerField(default=0)
    date_delivrance = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = 'prescription'
        verbose_name = 'Prescription'
        verbose_name_plural = 'Prescriptions'
        constraints = [
            models.UniqueConstraint(
                fields=['id_consultation', 'id_medicament'],
                name='pk_logique_prescription_consult_med',
            )
        ]

    def __str__(self):
        return f'{self.id_medicament.nom_medicament} (Consult #{self.id_consultation_id})'


# 12. PRESTATION_FINANCIERE
class PrestationFinanciere(models.Model):
    id_prestation = models.AutoField(primary_key=True)
    nature_prestation = models.CharField(max_length=80)
    cout_unitaire = models.DecimalField(max_digits=10, decimal_places=0, default=0)
    mode_prise_en_charge = models.CharField(max_length=60, default='Non Assuré')
    montant_recu = models.DecimalField(max_digits=10, decimal_places=0, default=0)
    part_structure = models.DecimalField(max_digits=10, decimal_places=0, default=0)
    date_facturation = models.DateTimeField(default=timezone.now)
    id_visite = models.ForeignKey(
        Visite,
        on_delete=models.CASCADE,
        db_column='id_visite',
        related_name='prestations',
    )

    class Meta:
        db_table = 'prestation_financiere'
        verbose_name = 'Prestation financière'
        verbose_name_plural = 'Prestations financières'
        ordering = ['-date_facturation']

    def __str__(self):
        return f'{self.nature_prestation} — {self.cout_unitaire} FCFA'
