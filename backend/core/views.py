"""
Vues REST API du Centre Médical de l'INP-HB (Sites Centre et Nord).
Chaque endpoint applique un cloisonnement strict côté serveur (secret médical).
"""

from collections import defaultdict
from datetime import datetime, timedelta
from decimal import Decimal
import re
import unicodedata

from django.contrib.auth.hashers import check_password, make_password
from django.db import transaction
from django.db.models import Count, Q, Sum
from django.utils import timezone
from rest_framework import permissions, status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from .audit import log_audit, read_audit_logs
from .auth import create_access_token, role_required
from .constants import (
    CATALOGUE_EXAMENS,
    CATEGORIES_PATIENT,
    GROUPES_SANGUINS,
    MODES_ENTREE,
    NATURES_PRESTATION,
    PROTECTIONS_SOCIALES,
    RECHERCHE_TUBERCULOSE,
    ROLES_CODES,
    SERVICES_ORIENTATION,
    SEXES,
    SPECIALITES_LABO,
    STATUTS_CONJUGAUX,
    STATUTS_VISITE,
    TARIFS_PRESTATIONS,
    TAUX_PRISE_EN_CHARGE,
    TRANCHES_AGE,
    TYPES_DOCUMENT,
    TYPES_POPULATION,
    TYPES_VISITE,
    VALEUR_B_FCFA,
    VOIES_ADMINISTRATION,
)
from .models import (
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
from .serializers import (
    AvisPatientSerializer,
    CentreSanteSerializer,
    ConsultationSerializer,
    DocumentSerializer,
    ExamenComplementaireSerializer,
    MedicamentSerializer,
    PatientSerializer,
    PrescriptionPharmacieSerializer,
    PrescriptionSerializer,
    PrestationFinanciereSerializer,
    RoleSerializer,
    UtilisateurPublicSerializer,
    VisiteAccueilSerializer,
    VisiteCaisseSerializer,
)


def _normalize(text: str) -> str:
    if not text:
        return ''
    nfkd = unicodedata.normalize('NFKD', text)
    ascii_str = ''.join(c for c in nfkd if not unicodedata.combining(c))
    return re.sub(r'\s+', ' ', ascii_str).strip().lower()


def _next_numero_ordre(centre_id: int) -> int:
    today = timezone.localdate()
    last = (
        Visite.objects.filter(id_centre_id=centre_id, date_heure_arrivee__date=today)
        .order_by('-numero_ordre')
        .values_list('numero_ordre', flat=True)
        .first()
    )
    return (last or 0) + 1


def _scope_centre_queryset(qs, user, requested_centre: str = None, field: str = 'id_centre_id'):
    """
    Direction & Admin peuvent filtrer sur Centre, Nord ou Consolidé.
    Les autres rôles sont rattachés par défaut à leur site, avec possibilité de filtre si précisé.
    """
    if requested_centre and requested_centre not in ('all', 'tous', ''):
        try:
            return qs.filter(**{field: int(requested_centre)})
        except (ValueError, TypeError):
            pass
    if user.role_code not in ('DIRECTION', 'ADMIN') and user.id_centre_id:
        if requested_centre in ('all', 'tous'):
            return qs
        return qs.filter(**{field: user.id_centre_id})
    return qs


# ──────────────────────────────────────────────────────────────────────────────
# PUBLIC / RÉFÉRENTIELS / AUTHENTIFICATION
# ──────────────────────────────────────────────────────────────────────────────

@api_view(['GET'])
@permission_classes([permissions.AllowAny])
def referentiels(request):
    centres = CentreSanteSerializer(CentreSante.objects.all(), many=True).data
    roles = RoleSerializer(Role.objects.all(), many=True).data
    return Response({
        'centres': centres,
        'roles': roles,
        'roles_labels': ROLES_CODES,
        'tranches_age': [{'code': c, 'label': l} for c, l in TRANCHES_AGE],
        'protections_sociales': PROTECTIONS_SOCIALES,
        'types_visite': TYPES_VISITE,
        'modes_entree': MODES_ENTREE,
        'services_orientation': SERVICES_ORIENTATION,
        'statuts_visite': STATUTS_VISITE,
        'categories_patient': CATEGORIES_PATIENT,
        'types_population': TYPES_POPULATION,
        'sexes': SEXES,
        'groupes_sanguins': GROUPES_SANGUINS,
        'statuts_conjugaux': STATUTS_CONJUGAUX,
        'specialites_labo': SPECIALITES_LABO,
        'recherche_tuberculose': RECHERCHE_TUBERCULOSE,
        'voies_administration': VOIES_ADMINISTRATION,
        'natures_prestation': NATURES_PRESTATION,
        'types_document': TYPES_DOCUMENT,
        'tarifs_prestations': TARIFS_PRESTATIONS,
        'taux_prise_en_charge': TAUX_PRISE_EN_CHARGE,
        'valeur_b_fcfa': VALEUR_B_FCFA,
        'catalogue_examens': CATALOGUE_EXAMENS,
    })


DEMO_DESCRIPTIONS = {
    'ACCUEIL': {
        'titre': 'Accueil & Orientation',
        'resume': 'Recherche anti-doublon, fiche patient et file des arrivées',
        'cloisonnement': 'Sans accès aux diagnostics',
    },
    'PRATICIEN': {
        'titre': 'Médecin / ORL / Dentiste',
        'resume': 'Consultation, historique, prescriptions et billets d\'absence',
        'cloisonnement': 'Accès clinique complet',
    },
    'LABORATOIRE': {
        'titre': 'Laboratoire',
        'resume': 'Saisie résultats, cotation B, MILDA et dépistage CDIP/VIH',
        'cloisonnement': 'Sans diagnostic ni ordonnance',
    },
    'PHARMACIE': {
        'titre': 'Pharmacie',
        'resume': 'Conduite à tenir du jour et délivrance médicaments',
        'cloisonnement': 'Sans diagnostic médical',
    },
    'CAISSE': {
        'titre': 'Caisse & Facturation',
        'resume': 'Prestations, part patient / structure et recettes du jour',
        'cloisonnement': 'Zéro donnée médicale visible',
    },
    'DIRECTION': {
        'titre': 'Direction / Responsable',
        'resume': 'Indicateurs multi-centres et rapports mensuels (Tab. 42–45)',
        'cloisonnement': 'Données agrégées uniquement',
    },
    'ADMIN': {
        'titre': 'Administration',
        'resume': 'Comptes, rôles, fusion doublons et journal d\'audit',
        'cloisonnement': 'Gouvernance & sécurité',
    },
}


@api_view(['GET'])
@permission_classes([permissions.AllowAny])
def demo_accounts(request):
    """Renvoie un compte représentatif par rôle pour le sélecteur rapide de démonstration."""
    accounts = []
    seen_roles = set()
    preferred_order = ['ACCUEIL', 'PRATICIEN', 'LABORATOIRE', 'PHARMACIE', 'CAISSE', 'DIRECTION', 'ADMIN']
    qs = Utilisateur.objects.select_related('id_role', 'id_centre').filter(statut_compte='ACTIF').order_by('id_utilisateur')
    by_role = defaultdict(list)
    for u in qs:
        by_role[u.role_code].append(u)

    for role_code in preferred_order:
        if role_code in by_role and role_code not in seen_roles:
            u = by_role[role_code][0]
            meta = DEMO_DESCRIPTIONS.get(role_code, {})
            accounts.append({
                'id_utilisateur': u.id_utilisateur,
                'nom_complet': u.nom_complet,
                'identifiant_connexion': u.identifiant_connexion,
                'role': role_code,
                'role_label': meta.get('titre', ROLES_CODES.get(role_code, role_code)),
                'resume': meta.get('resume', ''),
                'cloisonnement': meta.get('cloisonnement', ''),
                'nom_centre': u.id_centre.nom_centre if u.id_centre_id else 'Centre & Nord',
            })
            seen_roles.add(role_code)
    return Response(accounts)


@api_view(['POST'])
@permission_classes([permissions.AllowAny])
def login_view(request):
    identifiant = (request.data.get('identifiant_connexion') or '').strip()
    mot_de_passe = request.data.get('mot_de_passe') or ''
    if not identifiant or not mot_de_passe:
        return Response(
            {'detail': 'Veuillez saisir votre identifiant et votre mot de passe.'},
            status=status.HTTP_400_BAD_REQUEST,
        )
    try:
        user = Utilisateur.objects.select_related('id_role', 'id_centre').get(identifiant_connexion=identifiant)
    except Utilisateur.DoesNotExist:
        return Response({'detail': 'Identifiant ou mot de passe incorrect.'}, status=status.HTTP_401_UNAUTHORIZED)

    if user.statut_compte != 'ACTIF':
        return Response({'detail': 'Ce compte est désactivé ou suspendu.'}, status=status.HTTP_403_FORBIDDEN)

    if not check_password(mot_de_passe, user.mot_de_passe_hash):
        return Response({'detail': 'Identifiant ou mot de passe incorrect.'}, status=status.HTTP_401_UNAUTHORIZED)

    token = create_access_token(user)
    log_audit('CONNEXION', user, cible=user.identifiant_connexion, details=f'Connexion réussie ({user.role_code})')
    return Response({'token': token, 'user': UtilisateurPublicSerializer(user).data})


@api_view(['POST'])
@permission_classes([permissions.AllowAny])
def demo_login_view(request):
    identifiant = (request.data.get('identifiant_connexion') or '').strip()
    if not identifiant:
        return Response({'detail': 'Compte de démonstration non précisé.'}, status=status.HTTP_400_BAD_REQUEST)
    try:
        user = Utilisateur.objects.select_related('id_role', 'id_centre').get(
            identifiant_connexion=identifiant, statut_compte='ACTIF'
        )
    except Utilisateur.DoesNotExist:
        return Response({'detail': 'Compte de démonstration introuvable.'}, status=status.HTTP_404_NOT_FOUND)

    token = create_access_token(user)
    log_audit('CONNEXION_DEMO', user, cible=user.identifiant_connexion, details=f'Accès rapide démo ({user.role_code})')
    return Response({'token': token, 'user': UtilisateurPublicSerializer(user).data})


@api_view(['GET'])
def me_view(request):
    return Response(UtilisateurPublicSerializer(request.user).data)


# ──────────────────────────────────────────────────────────────────────────────
# MODULE 1 : ACCUEIL — PATIENTS & VISITES (anti-doublon, zéro constante physique)
# ──────────────────────────────────────────────────────────────────────────────

@api_view(['GET'])
@permission_classes([role_required('ACCUEIL', 'PRATICIEN', 'ADMIN')])
def patients_search(request):
    q = (request.query_params.get('q') or '').strip()
    sexe = (request.query_params.get('sexe') or '').strip()
    categorie = (request.query_params.get('categorie_patient') or '').strip()
    qs = Patient.objects.annotate(nb_visites=Count('visites'))
    if q:
        q_num = re.sub(r'\D', '', q)
        filter_q = (
            Q(nom__icontains=q)
            | Q(prenoms__icontains=q)
            | Q(matricule_ou_carte_etudiant__icontains=q)
            | Q(profession__icontains=q)
            | Q(contacts__icontains=q)
            | Q(ecole_departement_classe__icontains=q)
        )
        if q_num:
            filter_q |= Q(id_patient=int(q_num))
            if len(q_num) <= 3:
                filter_q |= Q(age=int(q_num))
        qs = qs.filter(filter_q)
    if sexe:
        qs = qs.filter(sexe=sexe)
    if categorie:
        qs = qs.filter(categorie_patient=categorie)

    results = qs.order_by('nom', 'prenoms')[:40]
    return Response(PatientSerializer(results, many=True).data)


@api_view(['GET', 'POST'])
@permission_classes([role_required('ACCUEIL', 'PRATICIEN', 'ADMIN')])
def patients_list_create(request):
    if request.method == 'GET':
        q = (request.query_params.get('q') or '').strip()
        qs = Patient.objects.annotate(nb_visites=Count('visites'))
        if q:
            qs = qs.filter(
                Q(nom__icontains=q)
                | Q(prenoms__icontains=q)
                | Q(matricule_ou_carte_etudiant__icontains=q)
                | Q(contacts__icontains=q)
                | Q(profession__icontains=q)
            )
        return Response(PatientSerializer(qs.order_by('-id_patient')[:100], many=True).data)

    # POST : Vérification anti-doublon préalable (avertissement si non forcé)
    force = request.data.get('force_creation', False)
    nom = (request.data.get('nom') or '').strip()
    prenoms = (request.data.get('prenoms') or '').strip()
    matricule = (request.data.get('matricule_ou_carte_etudiant') or '').strip()

    if not force:
        dup_q = Q()
        if nom and prenoms:
            dup_q |= Q(nom__iexact=nom, prenoms__iexact=prenoms)
        if matricule:
            dup_q |= Q(matricule_ou_carte_etudiant__iexact=matricule)
        if dup_q:
            matches = Patient.objects.filter(dup_q)
            if matches.exists():
                return Response(
                    {
                        'detail': 'Un dossier similaire existe déjà. Vérifiez les résultats anti-doublon avant de créer un nouveau dossier.',
                        'doublons': PatientSerializer(matches[:5], many=True).data,
                    },
                    status=status.HTTP_409_CONFLICT,
                )

    serializer = PatientSerializer(data=request.data)
    if serializer.is_valid():
        patient = serializer.save()
        log_audit(
            'CREATION_PATIENT',
            request.user,
            cible=patient.code_dossier,
            details=f'{patient.nom} {patient.prenoms} ({patient.categorie_patient}, tranche {patient.tranche_age})',
        )
        return Response(PatientSerializer(patient).data, status=status.HTTP_201_CREATED)
    return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


@api_view(['GET', 'PATCH'])
@permission_classes([role_required('ACCUEIL', 'PRATICIEN', 'ADMIN')])
def patient_detail(request, pk):
    try:
        patient = Patient.objects.annotate(nb_visites=Count('visites')).get(pk=pk)
    except Patient.DoesNotExist:
        return Response({'detail': 'Patient introuvable.'}, status=status.HTTP_404_NOT_FOUND)

    if request.method == 'GET':
        return Response(PatientSerializer(patient).data)

    serializer = PatientSerializer(patient, data=request.data, partial=True)
    if serializer.is_valid():
        patient = serializer.save()
        log_audit('MODIFICATION_PATIENT', request.user, cible=patient.code_dossier, details=f'Mise à jour fiche administrative')
        return Response(PatientSerializer(patient).data)
    return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


@api_view(['GET', 'POST'])
@permission_classes([role_required('ACCUEIL', 'PRATICIEN', 'ADMIN')])
def visites_list_create(request):
    if request.method == 'GET':
        qs = (
            Visite.objects.select_related('id_patient', 'id_centre', 'id_utilisateur_accueil', 'consultation')
            .prefetch_related('examens', 'prestations', 'consultation__prescriptions')
        )
        centre = request.query_params.get('centre')
        qs = _scope_centre_queryset(qs, request.user, centre)
        statut = request.query_params.get('statut')
        if statut and statut != 'TOUS':
            qs = qs.filter(statut_visite=statut)
        service = request.query_params.get('service')
        if service and service != 'TOUS':
            qs = qs.filter(service_orientation=service)
        date_str = request.query_params.get('date')
        if date_str == 'today':
            qs = qs.filter(date_heure_arrivee__date=timezone.localdate())
        elif date_str:
            qs = qs.filter(date_heure_arrivee__date=date_str)
        q = (request.query_params.get('q') or '').strip()
        if q:
            qs = qs.filter(
                Q(id_patient__nom__icontains=q)
                | Q(id_patient__prenoms__icontains=q)
                | Q(id_patient__matricule_ou_carte_etudiant__icontains=q)
                | Q(motif__icontains=q)
            )
        return Response(VisiteAccueilSerializer(qs.order_by('-date_heure_arrivee')[:120], many=True).data)

    # POST : Création d'une visite avec numéro d'ordre journalier auto
    data = request.data.copy()
    centre_id = data.get('id_centre') or (request.user.id_centre_id or 1)
    try:
        centre_id = int(centre_id)
    except (ValueError, TypeError):
        return Response({'detail': 'Centre de santé invalide.'}, status=status.HTTP_400_BAD_REQUEST)

    data['id_centre'] = centre_id
    serializer = VisiteAccueilSerializer(data=data)
    if not serializer.is_valid():
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    with transaction.atomic():
        numero = _next_numero_ordre(centre_id)
        service_orient = serializer.validated_data.get('service_orientation', 'Médecine Générale')
        initial_statut = 'EN_EXAMEN' if service_orient == 'Laboratoire' else 'EN_ATTENTE'
        visite = serializer.save(
            numero_ordre=numero,
            id_utilisateur_accueil=request.user,
            statut_visite=initial_statut,
        )
        # Si orienté directement vers le Laboratoire, créer un examen en attente optionnel
        type_examen_direct = (request.data.get('type_examen_direct') or '').strip()
        if service_orient == 'Laboratoire' and type_examen_direct:
            ExamenComplementaire.objects.create(
                id_visite=visite,
                specialite_labo=request.data.get('specialite_labo') or 'Parasitologie',
                type_examen=type_examen_direct,
                cotation_b=int(request.data.get('cotation_b') or 15),
                patient_exterieur=(visite.id_patient.categorie_patient == 'Extérieur'),
            )

    log_audit(
        'NOUVELLE_VISITE',
        request.user,
        cible=f'Visite #{visite.numero_ordre}',
        details=f'{visite.id_patient.code_dossier} orienté vers {visite.service_orientation} ({visite.id_centre.nom_centre})',
    )
    return Response(VisiteAccueilSerializer(visite).data, status=status.HTTP_201_CREATED)


@api_view(['PATCH'])
@permission_classes([role_required('ACCUEIL', 'PRATICIEN', 'ADMIN')])
def visite_update_statut(request, pk):
    try:
        visite = Visite.objects.get(pk=pk)
    except Visite.DoesNotExist:
        return Response({'detail': 'Visite introuvable.'}, status=status.HTTP_404_NOT_FOUND)

    new_statut = request.data.get('statut_visite')
    if new_statut and new_statut in STATUTS_VISITE:
        visite.statut_visite = new_statut
    new_service = request.data.get('service_orientation')
    if new_service:
        visite.service_orientation = new_service
    visite.save()
    return Response(VisiteAccueilSerializer(visite).data)


# ──────────────────────────────────────────────────────────────────────────────
# MODULE 2 : CORPS MÉDICAL (Médecin, ORL, Dentiste)
# ──────────────────────────────────────────────────────────────────────────────

@api_view(['GET'])
@permission_classes([role_required('PRATICIEN', 'ADMIN')])
def praticien_queue(request):
    qs = (
        Visite.objects.select_related('id_patient', 'id_centre', 'id_utilisateur_accueil', 'consultation')
        .prefetch_related('examens', 'prestations', 'consultation__prescriptions')
    )
    qs = _scope_centre_queryset(qs, request.user, request.query_params.get('centre'))
    service = request.query_params.get('service')
    if service and service != 'TOUS':
        qs = qs.filter(service_orientation=service)
    statut = request.query_params.get('statut')
    if statut and statut != 'TOUS':
        qs = qs.filter(statut_visite=statut)
    return Response(VisiteAccueilSerializer(qs.order_by('-date_heure_arrivee')[:80], many=True).data)


@api_view(['GET'])
@permission_classes([role_required('PRATICIEN', 'ADMIN')])
def patient_historique_medical(request, pk):
    try:
        patient = Patient.objects.get(pk=pk)
    except Patient.DoesNotExist:
        return Response({'detail': 'Patient introuvable.'}, status=status.HTTP_404_NOT_FOUND)

    visites = (
        Visite.objects.filter(id_patient=patient)
        .select_related('id_centre', 'id_utilisateur_accueil', 'consultation', 'consultation__id_utilisateur_praticien')
        .prefetch_related(
            'consultation__prescriptions__id_medicament',
            'examens__id_utilisateur_labo',
            'documents',
        )
        .order_by('-date_heure_arrivee')
    )

    history = []
    for v in visites:
        consult_data = ConsultationSerializer(v.consultation).data if hasattr(v, 'consultation') else None
        history.append({
            'id_visite': v.id_visite,
            'numero_ordre': v.numero_ordre,
            'date_heure_arrivee': v.date_heure_arrivee.strftime('%Y-%m-%dT%H:%M:%S'),
            'nom_centre': v.id_centre.nom_centre,
            'type_visite': v.type_visite,
            'mode_entree': v.mode_entree,
            'motif': v.motif,
            'service_orientation': v.service_orientation,
            'statut_visite': v.statut_visite,
            'consultation': consult_data,
            'examens': ExamenComplementaireSerializer(v.examens.all(), many=True).data,
            'documents': DocumentSerializer(v.documents.all(), many=True).data,
        })

    return Response({
        'patient': PatientSerializer(patient).data,
        'visites': history,
    })


@api_view(['GET', 'POST'])
@permission_classes([role_required('PRATICIEN', 'ADMIN')])
def consultations_list_create(request):
    if request.method == 'GET':
        qs = Consultation.objects.select_related('id_visite', 'id_utilisateur_praticien').prefetch_related(
            'prescriptions__id_medicament'
        )
        visite_id = request.query_params.get('id_visite')
        if visite_id:
            qs = qs.filter(id_visite_id=visite_id)
        return Response(ConsultationSerializer(qs.order_by('-date_consultation')[:60], many=True).data)

    # POST : Création ou mise à jour de la consultation (1:1 avec id_visite) + prescriptions + examens demandés
    visite_id = request.data.get('id_visite')
    if not visite_id:
        return Response({'detail': 'Identifiant de visite requis.'}, status=status.HTTP_400_BAD_REQUEST)
    try:
        visite = Visite.objects.select_related('id_patient').get(pk=visite_id)
    except Visite.DoesNotExist:
        return Response({'detail': 'Visite introuvable.'}, status=status.HTTP_404_NOT_FOUND)

    prescriptions_payload = request.data.get('prescriptions', [])
    examens_payload = request.data.get('examens_demandes', [])

    with transaction.atomic():
        defaults = {
            'id_utilisateur_praticien': request.user,
            'antecedents_medicaux': request.data.get('antecedents_medicaux', ''),
            'antecedents_chirurgicaux_gyneco': request.data.get('antecedents_chirurgicaux_gyneco', ''),
            'modes_de_vie': request.data.get('modes_de_vie', ''),
            'recherche_tuberculose': request.data.get('recherche_tuberculose', 'Non suspect'),
            'examen_physique': request.data.get('examen_physique', ''),
            'diagnostic_retenu': request.data.get('diagnostic_retenu', ''),
            'autres_pathologies': request.data.get('autres_pathologies', ''),
            'conseils_hygieno_dietetiques': request.data.get('conseils_hygieno_dietetiques', ''),
            'date_consultation': timezone.now(),
        }
        consultation, created = Consultation.objects.update_or_create(id_visite=visite, defaults=defaults)

        # Ajout / mise à jour des lignes de prescription (Conduite à tenir)
        if isinstance(prescriptions_payload, list):
            for line in prescriptions_payload:
                med_id = line.get('id_medicament')
                if not med_id:
                    continue
                Prescription.objects.update_or_create(
                    id_consultation=consultation,
                    id_medicament_id=int(med_id),
                    defaults={
                        'posologie': line.get('posologie', ''),
                        'voie_administration': line.get('voie_administration', 'Orale'),
                        'duree': line.get('duree', ''),
                        'quantite_prescrite': max(1, int(line.get('quantite_prescrite') or 1)),
                    },
                )

        # Prescription d'examens complémentaires vers le Laboratoire
        has_new_exam = False
        if isinstance(examens_payload, list):
            for ex in examens_payload:
                type_ex = (ex.get('type_examen') or '').strip()
                if not type_ex:
                    continue
                ExamenComplementaire.objects.create(
                    id_visite=visite,
                    specialite_labo=ex.get('specialite_labo', 'Parasitologie'),
                    type_examen=type_ex,
                    cotation_b=int(ex.get('cotation_b') or 15),
                    patient_exterieur=(visite.id_patient.categorie_patient == 'Extérieur'),
                    milda=bool(ex.get('milda', False)),
                    cdip_propose=bool(ex.get('cdip_propose', False)),
                )
                has_new_exam = True

        # Mise à jour automatique du statut du parcours patient
        if has_new_exam or visite.examens.filter(id_utilisateur_labo__isnull=True).exists():
            visite.statut_visite = 'EN_EXAMEN'
        elif consultation.prescriptions.filter(date_delivrance__isnull=True).exists():
            visite.statut_visite = 'EN_PHARMACIE'
        else:
            visite.statut_visite = 'EN_CAISSE'
        visite.save(update_fields=['statut_visite'])

    log_audit(
        'CONSULTATION_ENREGISTREE',
        request.user,
        cible=f'Visite #{visite.numero_ordre}',
        details=f'Consultation {"créée" if created else "mise à jour"} ({visite.id_patient.code_dossier}) — {len(prescriptions_payload)} prescription(s), {len(examens_payload)} examen(s)',
    )
    consultation = Consultation.objects.prefetch_related('prescriptions__id_medicament').get(pk=consultation.pk)
    return Response(
        {
            'consultation': ConsultationSerializer(consultation).data,
            'statut_visite': visite.statut_visite,
        },
        status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
    )


@api_view(['GET', 'POST'])
@permission_classes([role_required('PRATICIEN', 'LABORATOIRE', 'PHARMACIE', 'ADMIN')])
def medicaments_list_create(request):
    if request.method == 'GET':
        q = (request.query_params.get('q') or '').strip()
        qs = Medicament.objects.all()
        if q:
            qs = qs.filter(Q(nom_medicament__icontains=q) | Q(forme_dosage__icontains=q))
        return Response(MedicamentSerializer(qs.order_by('nom_medicament'), many=True).data)

    if request.user.role_code not in ('PHARMACIE', 'ADMIN'):
        return Response({'detail': 'Seule la Pharmacie ou l\'Administration peut ajouter un médicament.'}, status=status.HTTP_403_FORBIDDEN)
    serializer = MedicamentSerializer(data=request.data)
    if serializer.is_valid():
        med = serializer.save()
        log_audit('AJOUT_MEDICAMENT', request.user, cible=med.nom_medicament, details=med.forme_dosage)
        return Response(MedicamentSerializer(med).data, status=status.HTTP_201_CREATED)
    return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


@api_view(['POST'])
@permission_classes([role_required('PRATICIEN', 'LABORATOIRE', 'CAISSE', 'ACCUEIL', 'ADMIN')])
def documents_create(request):
    visite_id = request.data.get('id_visite')
    type_doc = request.data.get('type_document', 'FICHE_VISITE')
    if not visite_id or type_doc not in TYPES_DOCUMENT:
        return Response({'detail': 'Visite ou type de document invalide.'}, status=status.HTTP_400_BAD_REQUEST)
    try:
        visite = Visite.objects.get(pk=visite_id)
    except Visite.DoesNotExist:
        return Response({'detail': 'Visite introuvable.'}, status=status.HTTP_404_NOT_FOUND)
    doc = Document.objects.create(id_visite=visite, type_document=type_doc)
    log_audit('IMPRESSION_DOCUMENT', request.user, cible=f'Visite #{visite.numero_ordre}', details=f'Génération : {type_doc}')
    return Response(DocumentSerializer(doc).data, status=status.HTTP_201_CREATED)


# ──────────────────────────────────────────────────────────────────────────────
# MODULE 3 : LABORATOIRE (Sans diagnostic ni ordonnance)
# ──────────────────────────────────────────────────────────────────────────────

@api_view(['GET', 'POST'])
@permission_classes([role_required('LABORATOIRE', 'PRATICIEN', 'ADMIN')])
def examens_list_create(request):
    if request.method == 'GET':
        qs = ExamenComplementaire.objects.select_related(
            'id_visite', 'id_visite__id_patient', 'id_visite__id_centre', 'id_utilisateur_labo'
        )
        qs = _scope_centre_queryset(qs, request.user, request.query_params.get('centre'), field='id_visite__id_centre_id')
        statut = request.query_params.get('statut')
        if statut == 'en_attente':
            qs = qs.filter(id_utilisateur_labo__isnull=True)
        elif statut == 'valide':
            qs = qs.filter(id_utilisateur_labo__isnull=False)
        specialite = request.query_params.get('specialite')
        if specialite and specialite != 'TOUS':
            qs = qs.filter(specialite_labo=specialite)
        q = (request.query_params.get('q') or '').strip()
        if q:
            qs = qs.filter(
                Q(type_examen__icontains=q)
                | Q(id_visite__id_patient__nom__icontains=q)
                | Q(id_visite__id_patient__prenoms__icontains=q)
                | Q(code_depistage_client__icontains=q)
            )
        return Response(ExamenComplementaireSerializer(qs.order_by('-id_examen')[:120], many=True).data)

    # POST : Création d'une demande d'examen (Praticien ou Labo direct)
    visite_id = request.data.get('id_visite')
    try:
        visite = Visite.objects.select_related('id_patient').get(pk=visite_id)
    except (Visite.DoesNotExist, TypeError, ValueError):
        return Response({'detail': 'Visite introuvable.'}, status=status.HTTP_404_NOT_FOUND)

    ex = ExamenComplementaire.objects.create(
        id_visite=visite,
        specialite_labo=request.data.get('specialite_labo', 'Parasitologie'),
        type_examen=request.data.get('type_examen', 'TDR Paludisme'),
        cotation_b=int(request.data.get('cotation_b') or 15),
        patient_exterieur=bool(request.data.get('patient_exterieur', visite.id_patient.categorie_patient == 'Extérieur')),
        milda=bool(request.data.get('milda', False)),
        cdip_propose=bool(request.data.get('cdip_propose', False)),
        cdip_realise=bool(request.data.get('cdip_realise', False)),
        code_depistage_client=request.data.get('code_depistage_client', ''),
    )
    if visite.statut_visite in ('EN_ATTENTE', 'EN_CONSULTATION'):
        visite.statut_visite = 'EN_EXAMEN'
        visite.save(update_fields=['statut_visite'])
    log_audit('DEMANDE_EXAMEN', request.user, cible=f'Examen #{ex.id_examen}', details=f'{ex.type_examen} ({ex.specialite_labo})')
    return Response(ExamenComplementaireSerializer(ex).data, status=status.HTTP_201_CREATED)


@api_view(['PATCH'])
@permission_classes([role_required('LABORATOIRE', 'ADMIN')])
def examen_validate(request, pk):
    try:
        ex = ExamenComplementaire.objects.select_related('id_visite').get(pk=pk)
    except ExamenComplementaire.DoesNotExist:
        return Response({'detail': 'Examen introuvable.'}, status=status.HTTP_404_NOT_FOUND)

    for field in ('specialite_labo', 'type_examen', 'resultat', 'code_depistage_client', 'piece_jointe_url'):
        if field in request.data:
            setattr(ex, field, request.data[field])
    for bool_field in ('patient_exterieur', 'milda', 'cdip_propose', 'cdip_realise'):
        if bool_field in request.data:
            setattr(ex, bool_field, bool(request.data[bool_field]))
    if 'cotation_b' in request.data:
        ex.cotation_b = max(0, int(request.data['cotation_b'] or 0))

    ex.date_examen = timezone.now()
    ex.id_utilisateur_labo = request.user
    ex.save()

    # Avancer le statut de la visite si tous les examens sont validés
    visite = ex.id_visite
    remaining = visite.examens.filter(id_utilisateur_labo__isnull=True).exists()
    if not remaining and visite.statut_visite == 'EN_EXAMEN':
        if hasattr(visite, 'consultation') and visite.consultation.prescriptions.filter(date_delivrance__isnull=True).exists():
            visite.statut_visite = 'EN_PHARMACIE'
        elif hasattr(visite, 'consultation'):
            visite.statut_visite = 'EN_CAISSE'
        else:
            visite.statut_visite = 'EN_ATTENTE'
        visite.save(update_fields=['statut_visite'])

    log_audit(
        'VALIDATION_EXAMEN',
        request.user,
        cible=f'Examen #{ex.id_examen}',
        details=f'{ex.type_examen} validé (B={ex.cotation_b}, MILDA={ex.milda}, CDIP={ex.cdip_realise})',
    )
    return Response(ExamenComplementaireSerializer(ex).data)


# ──────────────────────────────────────────────────────────────────────────────
# MODULE 4 : PHARMACIE (Conduite à tenir uniquement — aucun diagnostic)
# ──────────────────────────────────────────────────────────────────────────────

@api_view(['GET'])
@permission_classes([role_required('PHARMACIE', 'ADMIN')])
def pharmacie_prescriptions(request):
    qs = Prescription.objects.select_related(
        'id_medicament',
        'id_consultation',
        'id_consultation__id_utilisateur_praticien',
        'id_consultation__id_visite',
        'id_consultation__id_visite__id_patient',
        'id_consultation__id_visite__id_centre',
    )
    qs = _scope_centre_queryset(
        qs, request.user, request.query_params.get('centre'), field='id_consultation__id_visite__id_centre_id'
    )
    statut = request.query_params.get('statut')
    if statut == 'en_attente':
        qs = qs.filter(date_delivrance__isnull=True)
    elif statut == 'delivre':
        qs = qs.filter(date_delivrance__isnull=False)
    q = (request.query_params.get('q') or '').strip()
    if q:
        q_num = re.sub(r'\D', '', q)
        filter_q = (
            Q(id_consultation__id_visite__id_patient__nom__icontains=q)
            | Q(id_consultation__id_visite__id_patient__prenoms__icontains=q)
            | Q(id_consultation__id_visite__id_patient__matricule_ou_carte_etudiant__icontains=q)
            | Q(id_medicament__nom_medicament__icontains=q)
        )
        if q_num:
            filter_q |= Q(id_consultation__id_visite__id_patient__id_patient=int(q_num))
        qs = qs.filter(filter_q)
    return Response(PrescriptionPharmacieSerializer(qs.order_by('-id_consultation__date_consultation')[:150], many=True).data)


@api_view(['PATCH'])
@permission_classes([role_required('PHARMACIE', 'ADMIN')])
def pharmacie_delivrer(request, pk):
    try:
        rx = Prescription.objects.select_related('id_consultation__id_visite', 'id_medicament').get(pk=pk)
    except Prescription.DoesNotExist:
        return Response({'detail': 'Ligne de prescription introuvable.'}, status=status.HTTP_404_NOT_FOUND)

    qty = request.data.get('quantite_delivree', rx.quantite_prescrite)
    rx.quantite_delivree = max(0, int(qty))
    rx.date_delivrance = timezone.now()
    rx.save()

    visite = rx.id_consultation.id_visite
    remaining = rx.id_consultation.prescriptions.filter(date_delivrance__isnull=True).exists()
    if not remaining and visite.statut_visite == 'EN_PHARMACIE':
        visite.statut_visite = 'EN_CAISSE'
        visite.save(update_fields=['statut_visite'])

    log_audit(
        'DELIVRANCE_MEDICAMENT',
        request.user,
        cible=f'Visite #{visite.numero_ordre}',
        details=f'{rx.id_medicament.nom_medicament} — Qté délivrée : {rx.quantite_delivree}/{rx.quantite_prescrite}',
    )
    return Response(PrescriptionPharmacieSerializer(rx).data)


@api_view(['GET'])
@permission_classes([role_required('PHARMACIE', 'DIRECTION', 'ADMIN')])
def pharmacie_top_medicaments(request):
    qs = Prescription.objects.filter(date_delivrance__isnull=False)
    centre = request.query_params.get('centre')
    qs = _scope_centre_queryset(
        qs, request.user, centre, field='id_consultation__id_visite__id_centre_id'
    )
    top = (
        qs.values('id_medicament', 'id_medicament__nom_medicament', 'id_medicament__forme_dosage')
        .annotate(total_delivre=Sum('quantite_delivree'), nb_lignes=Count('id'))
        .order_by('-total_delivre')[:10]
    )
    return Response([
        {
            'id_medicament': row['id_medicament'],
            'nom_medicament': row['id_medicament__nom_medicament'],
            'forme_dosage': row['id_medicament__forme_dosage'],
            'total_delivre': row['total_delivre'] or 0,
            'nb_lignes': row['nb_lignes'],
        }
        for row in top
    ])


# ──────────────────────────────────────────────────────────────────────────────
# MODULE 5 : CAISSE / AGENT ADMINISTRATIF (ZERO DONNEE MEDICALE !)
# ──────────────────────────────────────────────────────────────────────────────

@api_view(['GET'])
@permission_classes([role_required('CAISSE', 'ADMIN')])
def caisse_visites(request):
    """Liste strictement cloisonnée : aucun motif, diagnostic, résultat d'examen ni prescription."""
    qs = (
        Visite.objects.select_related('id_patient', 'id_centre', 'consultation')
        .prefetch_related('prestations', 'examens')
    )
    qs = _scope_centre_queryset(qs, request.user, request.query_params.get('centre'))
    statut = request.query_params.get('statut')
    if statut and statut != 'TOUS':
        qs = qs.filter(statut_visite=statut)
    q = (request.query_params.get('q') or '').strip()
    if q:
        qs = qs.filter(
            Q(id_patient__nom__icontains=q)
            | Q(id_patient__prenoms__icontains=q)
            | Q(id_patient__matricule_ou_carte_etudiant__icontains=q)
        )
    return Response(VisiteCaisseSerializer(qs.order_by('-date_heure_arrivee')[:100], many=True).data)


@api_view(['GET', 'POST'])
@permission_classes([role_required('CAISSE', 'ADMIN')])
def caisse_prestations(request):
    if request.method == 'GET':
        qs = PrestationFinanciere.objects.select_related('id_visite', 'id_visite__id_patient', 'id_visite__id_centre')
        qs = _scope_centre_queryset(qs, request.user, request.query_params.get('centre'), field='id_visite__id_centre_id')
        nature = request.query_params.get('nature')
        if nature and nature != 'TOUS':
            qs = qs.filter(nature_prestation=nature)
        return Response(PrestationFinanciereSerializer(qs.order_by('-date_facturation')[:150], many=True).data)

    visite_id = request.data.get('id_visite')
    try:
        visite = Visite.objects.select_related('id_patient').get(pk=visite_id)
    except (Visite.DoesNotExist, TypeError, ValueError):
        return Response({'detail': 'Visite introuvable.'}, status=status.HTTP_404_NOT_FOUND)

    nature = request.data.get('nature_prestation', 'Consultations')
    mode = request.data.get('mode_prise_en_charge') or visite.id_patient.protection_sociale or 'Non Assuré'
    cout = Decimal(str(request.data.get('cout_unitaire', TARIFS_PRESTATIONS.get(nature, 1000))))

    taux = Decimal(str(TAUX_PRISE_EN_CHARGE.get(mode, 0.0)))
    default_part_structure = (cout * taux).quantize(Decimal('1'))
    default_montant_recu = cout - default_part_structure

    part_structure = Decimal(str(request.data.get('part_structure', default_part_structure)))
    montant_recu = Decimal(str(request.data.get('montant_recu', default_montant_recu)))

    prestation = PrestationFinanciere.objects.create(
        id_visite=visite,
        nature_prestation=nature,
        cout_unitaire=cout,
        mode_prise_en_charge=mode,
        montant_recu=montant_recu,
        part_structure=part_structure,
    )

    if request.data.get('cloturer_visite', True):
        visite.statut_visite = 'CLOTUREE'
        visite.save(update_fields=['statut_visite'])

    log_audit(
        'ENCAISSEMENT_CAISSE',
        request.user,
        cible=f'Visite #{visite.numero_ordre}',
        details=f'{nature} : {int(cout)} FCFA (reçu {int(montant_recu)}, part structure {int(part_structure)}, {mode})',
    )
    return Response(PrestationFinanciereSerializer(prestation).data, status=status.HTTP_201_CREATED)


@api_view(['GET'])
@permission_classes([role_required('CAISSE', 'ADMIN')])
def caisse_recettes_jour(request):
    today = timezone.localdate()
    qs = PrestationFinanciere.objects.all()
    qs = _scope_centre_queryset(qs, request.user, request.query_params.get('centre'), field='id_visite__id_centre_id')

    qs_today = qs.filter(date_facturation__date=today)
    totals_today = qs_today.aggregate(
        total_facture=Sum('cout_unitaire'),
        total_recu=Sum('montant_recu'),
        total_part_structure=Sum('part_structure'),
        nb_actes=Count('id_prestation'),
    )
    totals_all = qs.aggregate(
        total_facture=Sum('cout_unitaire'),
        total_recu=Sum('montant_recu'),
        total_part_structure=Sum('part_structure'),
        nb_actes=Count('id_prestation'),
    )
    par_nature = (
        qs.values('nature_prestation')
        .annotate(
            nb=Count('id_prestation'),
            total=Sum('cout_unitaire'),
            recu=Sum('montant_recu'),
            structure=Sum('part_structure'),
        )
        .order_by('-total')
    )
    return Response({
        'date': str(today),
        'jour': {k: int(v or 0) for k, v in totals_today.items()},
        'cumul': {k: int(v or 0) for k, v in totals_all.items()},
        'par_nature': [
            {
                'nature_prestation': r['nature_prestation'],
                'nb': r['nb'],
                'total': int(r['total'] or 0),
                'recu': int(r['recu'] or 0),
                'structure': int(r['structure'] or 0),
            }
            for r in par_nature
        ],
    })


# ──────────────────────────────────────────────────────────────────────────────
# MODULE 6 : DIRECTION — TABLEAUX DU RAPPORT MENSUEL (42, 43, 44, 45)
# ──────────────────────────────────────────────────────────────────────────────

@api_view(['GET'])
@permission_classes([role_required('DIRECTION', 'ADMIN')])
def direction_dashboard(request):
    centre = request.query_params.get('centre', 'all')
    mois = (request.query_params.get('mois') or '').strip()  # format YYYY-MM ou 'all'

    visites = Visite.objects.select_related('id_patient', 'id_centre')
    examens = ExamenComplementaire.objects.select_related('id_visite', 'id_visite__id_centre')
    prestations = PrestationFinanciere.objects.select_related('id_visite', 'id_visite__id_centre')
    avis = AvisPatient.objects.select_related('id_centre')

    if centre and centre not in ('all', 'tous'):
        try:
            cid = int(centre)
            visites = visites.filter(id_centre_id=cid)
            examens = examens.filter(id_visite__id_centre_id=cid)
            prestations = prestations.filter(id_visite__id_centre_id=cid)
            avis = avis.filter(id_centre_id=cid)
        except ValueError:
            pass

    if mois and mois != 'all' and re.match(r'^\d{4}-\d{2}$', mois):
        year, month = int(mois[:4]), int(mois[5:7])
        visites = visites.filter(date_heure_arrivee__year=year, date_heure_arrivee__month=month)
        examens = examens.filter(id_visite__date_heure_arrivee__year=year, id_visite__date_heure_arrivee__month=month)
        prestations = prestations.filter(date_facturation__year=year, date_facturation__month=month)
        avis = avis.filter(date_avis__year=year, date_avis__month=month)

    # Liste des mois disponibles pour le filtre
    available_months = sorted(
        {d.strftime('%Y-%m') for d in Visite.objects.values_list('date_heure_arrivee', flat=True)},
        reverse=True,
    )

    total_visites = visites.count()
    patient_ids = visites.values_list('id_patient_id', flat=True).distinct()
    total_patients = patient_ids.count()
    nb_consultations = Consultation.objects.filter(id_visite__in=visites).count()

    # Répartition par les 7 tranches d'âge officielles
    tranche_counts = {code: 0 for code, _ in TRANCHES_AGE}
    for row in visites.values('id_patient__tranche_age').annotate(nb=Count('id_visite')):
        code = row['id_patient__tranche_age']
        if code in tranche_counts:
            tranche_counts[code] = row['nb']
    repartition_ages = [
        {'code': code, 'label': label, 'nb_visites': tranche_counts[code]}
        for code, label in TRANCHES_AGE
    ]

    # Répartition par catégorie de patient & protection sociale
    repartition_categories = [
        {'categorie': r['id_patient__categorie_patient'], 'nb': r['nb']}
        for r in visites.values('id_patient__categorie_patient').annotate(nb=Count('id_visite')).order_by('-nb')
    ]
    repartition_protections = [
        {'mode': r['id_patient__protection_sociale'], 'nb': r['nb']}
        for r in visites.values('id_patient__protection_sociale').annotate(nb=Count('id_visite')).order_by('-nb')
    ]
    repartition_centres = [
        {'nom_centre': r['id_centre__nom_centre'], 'nb_visites': r['nb']}
        for r in visites.values('id_centre__nom_centre').annotate(nb=Count('id_visite')).order_by('id_centre__nom_centre')
    ]

    # TABLEAU 42 — Activités & Cotation B du Laboratoire
    lab_by_spec = {s: {'specialite': s, 'nb_examens': 0, 'internes': 0, 'exterieurs': 0, 'total_b': 0, 'montant_fcfa': 0} for s in SPECIALITES_LABO}
    for ex in examens:
        bucket = lab_by_spec.setdefault(
            ex.specialite_labo,
            {'specialite': ex.specialite_labo, 'nb_examens': 0, 'internes': 0, 'exterieurs': 0, 'total_b': 0, 'montant_fcfa': 0},
        )
        bucket['nb_examens'] += 1
        if ex.patient_exterieur:
            bucket['exterieurs'] += 1
        else:
            bucket['internes'] += 1
        bucket['total_b'] += ex.cotation_b
        bucket['montant_fcfa'] += ex.cotation_b * VALEUR_B_FCFA
    tableau_42 = list(lab_by_spec.values())

    # TABLEAU 43 — Paludisme & MILDA
    palu_qs = examens.filter(
        Q(type_examen__icontains='tdr')
        | Q(type_examen__icontains='palu')
        | Q(type_examen__icontains='goutte')
    )
    tdr_total = palu_qs.filter(type_examen__icontains='tdr').count()
    tdr_positifs = palu_qs.filter(type_examen__icontains='tdr', resultat__icontains='positif').count()
    ge_total = palu_qs.filter(type_examen__icontains='goutte').count()
    ge_positifs = palu_qs.filter(type_examen__icontains='goutte', resultat__icontains='positif').count()
    milda_distribues = examens.filter(milda=True).count()
    tableau_43 = {
        'tdr_realises': tdr_total,
        'tdr_positifs': tdr_positifs,
        'tdr_negatifs': max(0, tdr_total - tdr_positifs),
        'ge_realisees': ge_total,
        'ge_positives': ge_positifs,
        'milda_distribues': milda_distribues,
        'taux_positivite': round(((tdr_positifs + ge_positifs) / max(1, tdr_total + ge_total)) * 100, 1),
    }

    # TABLEAU 44 — VIH / CDIP
    cdip_proposes = examens.filter(cdip_propose=True).count()
    cdip_realises = examens.filter(cdip_realise=True).count()
    cdip_positifs = examens.filter(cdip_realise=True, resultat__icontains='positif').count()
    tableau_44 = {
        'cdip_proposes': cdip_proposes,
        'cdip_realises': cdip_realises,
        'cdip_acceptation_pct': round((cdip_realises / max(1, cdip_proposes)) * 100, 1) if cdip_proposes else 0,
        'cdip_positifs_confidentiel': cdip_positifs,
        'codes_clients_attribues': examens.exclude(code_depistage_client='').count(),
    }

    # TABLEAU 45 — Redevances & Recettes par nature de prestation
    fin_by_nature = {
        n: {'nature_prestation': n, 'nb_actes': 0, 'total_facture': 0, 'montant_recu': 0, 'part_structure': 0}
        for n in NATURES_PRESTATION
    }
    for p in prestations:
        bucket = fin_by_nature.setdefault(
            p.nature_prestation,
            {'nature_prestation': p.nature_prestation, 'nb_actes': 0, 'total_facture': 0, 'montant_recu': 0, 'part_structure': 0},
        )
        bucket['nb_actes'] += 1
        bucket['total_facture'] += int(p.cout_unitaire)
        bucket['montant_recu'] += int(p.montant_recu)
        bucket['part_structure'] += int(p.part_structure)
    tableau_45 = list(fin_by_nature.values())

    tot_facture = sum(r['total_facture'] for r in tableau_45)
    tot_recu = sum(r['montant_recu'] for r in tableau_45)
    tot_structure = sum(r['part_structure'] for r in tableau_45)

    # Synthèse des avis patients (100% anonymes)
    avis_count = avis.count()
    note_moyenne = round(
        sum(a.note_satisfaction for a in avis) / avis_count, 2
    ) if avis_count else 0
    dist_notes = [
        {'note': n, 'nb': avis.filter(note_satisfaction=n).count()}
        for n in [5, 4, 3, 2, 1]
    ]

    return Response({
        'filtres': {'centre': centre, 'mois': mois or 'all', 'mois_disponibles': available_months},
        'kpis': {
            'total_visites': total_visites,
            'total_patients_uniques': total_patients,
            'total_consultations': nb_consultations,
            'total_examens': examens.count(),
            'total_b_labo': sum(r['total_b'] for r in tableau_42),
            'total_facture_fcfa': tot_facture,
            'total_recu_fcfa': tot_recu,
            'total_part_structure_fcfa': tot_structure,
            'note_satisfaction_moyenne': note_moyenne,
            'nb_avis': avis_count,
        },
        'repartition_ages': repartition_ages,
        'repartition_categories': repartition_categories,
        'repartition_protections': repartition_protections,
        'repartition_centres': repartition_centres,
        'tableau_42_labo': tableau_42,
        'tableau_43_paludisme': tableau_43,
        'tableau_44_cdip': tableau_44,
        'tableau_45_redevances': tableau_45,
        'avis_synthese': {
            'moyenne': note_moyenne,
            'total': avis_count,
            'distribution': dist_notes,
            'derniers': AvisPatientSerializer(avis[:8], many=True).data,
        },
    })


# ──────────────────────────────────────────────────────────────────────────────
# MODULE 7 : ADMINISTRATION, DOUBLONS, AUDIT & AVIS PATIENTS ANONYMES
# ──────────────────────────────────────────────────────────────────────────────

@api_view(['GET', 'POST'])
@permission_classes([permissions.AllowAny])
def avis_patients_view(request):
    """
    POST : Ouvert à tous (formulaire anonyme de satisfaction patient, sans lien vers PATIENT).
    GET  : Réservé à la Direction et à l'Administrateur.
    """
    if request.method == 'POST':
        serializer = AvisPatientSerializer(data=request.data)
        if serializer.is_valid():
            avis = serializer.save()
            log_audit(
                'AVIS_PATIENT_ANONYME',
                None,
                cible=avis.id_centre.nom_centre,
                details=f'Note anonyme : {avis.note_satisfaction}/5',
            )
            return Response(AvisPatientSerializer(avis).data, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    # GET protégé
    user = getattr(request, 'user', None)
    if not user or not getattr(user, 'is_authenticated', False) or user.role_code not in ('DIRECTION', 'ADMIN'):
        return Response(
            {'detail': 'La consultation globale des avis patients est réservée à la Direction et à l\'Administration.'},
            status=status.HTTP_403_FORBIDDEN,
        )
    qs = AvisPatient.objects.select_related('id_centre')
    centre = request.query_params.get('centre')
    if centre and centre not in ('all', 'tous'):
        qs = qs.filter(id_centre_id=centre)
    return Response(AvisPatientSerializer(qs.order_by('-date_avis')[:100], many=True).data)


@api_view(['GET', 'POST'])
@permission_classes([role_required('ADMIN')])
def admin_utilisateurs_list_create(request):
    if request.method == 'GET':
        qs = Utilisateur.objects.select_related('id_role', 'id_centre').order_by('id_role', 'nom_complet')
        return Response(UtilisateurPublicSerializer(qs, many=True).data)

    identifiant = (request.data.get('identifiant_connexion') or '').strip()
    nom_complet = (request.data.get('nom_complet') or '').strip()
    mot_de_passe = request.data.get('mot_de_passe') or 'inphb2026'
    id_role = request.data.get('id_role')
    id_centre = request.data.get('id_centre') or None

    if not identifiant or not nom_complet or not id_role:
        return Response(
            {'detail': 'Nom complet, identifiant de connexion et rôle sont requis.'},
            status=status.HTTP_400_BAD_REQUEST,
        )
    if Utilisateur.objects.filter(identifiant_connexion=identifiant).exists():
        return Response({'detail': 'Cet identifiant est déjà utilisé.'}, status=status.HTTP_409_CONFLICT)

    user = Utilisateur.objects.create(
        nom_complet=nom_complet,
        identifiant_connexion=identifiant,
        mot_de_passe_hash=make_password(mot_de_passe),
        statut_compte=request.data.get('statut_compte', 'ACTIF'),
        id_role_id=int(id_role),
        id_centre_id=int(id_centre) if id_centre else None,
    )
    log_audit('CREATION_UTILISATEUR', request.user, cible=user.identifiant_connexion, details=f'Rôle #{user.id_role_id}')
    user = Utilisateur.objects.select_related('id_role', 'id_centre').get(pk=user.pk)
    return Response(UtilisateurPublicSerializer(user).data, status=status.HTTP_201_CREATED)


@api_view(['PATCH'])
@permission_classes([role_required('ADMIN')])
def admin_utilisateur_update(request, pk):
    try:
        user = Utilisateur.objects.get(pk=pk)
    except Utilisateur.DoesNotExist:
        return Response({'detail': 'Utilisateur introuvable.'}, status=status.HTTP_404_NOT_FOUND)

    if 'nom_complet' in request.data:
        user.nom_complet = request.data['nom_complet']
    if 'statut_compte' in request.data:
        user.statut_compte = request.data['statut_compte']
    if 'id_role' in request.data and request.data['id_role']:
        user.id_role_id = int(request.data['id_role'])
    if 'id_centre' in request.data:
        user.id_centre_id = int(request.data['id_centre']) if request.data['id_centre'] else None
    if request.data.get('mot_de_passe'):
        user.mot_de_passe_hash = make_password(request.data['mot_de_passe'])
    user.save()
    log_audit('MODIFICATION_UTILISATEUR', request.user, cible=user.identifiant_connexion, details=f'Statut : {user.statut_compte}')
    user = Utilisateur.objects.select_related('id_role', 'id_centre').get(pk=user.pk)
    return Response(UtilisateurPublicSerializer(user).data)


@api_view(['GET'])
@permission_classes([role_required('ADMIN')])
def admin_doublons_detect(request):
    """Détecte les groupes de patients potentiellement en doublon (nom normalisé, matricule ou téléphone)."""
    patients = list(Patient.objects.annotate(nb_visites=Count('visites')).order_by('id_patient'))
    by_name = defaultdict(list)
    by_mat = defaultdict(list)
    by_phone = defaultdict(list)

    for p in patients:
        key_name = f'{_normalize(p.nom)}|{_normalize(p.prenoms)}'
        if len(key_name) > 3:
            by_name[key_name].append(p)
        mat = _normalize(p.matricule_ou_carte_etudiant)
        if mat:
            by_mat[mat].append(p)
        phone = re.sub(r'\D', '', p.contacts or '')
        if len(phone) >= 8:
            by_phone[phone].append(p)

    seen_sets = set()
    groupes = []
    for critere, mapping in [
        ('Nom & Prénoms identiques', by_name),
        ('Matricule identique', by_mat),
        ('Téléphone partagé (vérifier lien familial)', by_phone),
    ]:
        for _, plist in mapping.items():
            if len(plist) > 1:
                sig = tuple(sorted(p.id_patient for p in plist))
                if sig in seen_sets:
                    continue
                seen_sets.add(sig)
                groupes.append({
                    'critere': critere,
                    'patients': PatientSerializer(plist, many=True).data,
                })
    return Response(groupes)


@api_view(['POST'])
@permission_classes([role_required('ADMIN')])
def admin_doublons_fusionner(request):
    source_id = request.data.get('source_id')
    target_id = request.data.get('target_id')
    if not source_id or not target_id or int(source_id) == int(target_id):
        return Response({'detail': 'Veuillez sélectionner deux dossiers distincts.'}, status=status.HTTP_400_BAD_REQUEST)

    try:
        source = Patient.objects.get(pk=source_id)
        target = Patient.objects.get(pk=target_id)
    except Patient.DoesNotExist:
        return Response({'detail': 'Un des dossiers patient est introuvable.'}, status=status.HTTP_404_NOT_FOUND)

    with transaction.atomic():
        nb_moved = Visite.objects.filter(id_patient=source).update(id_patient=target)
        # Compléter les champs vides du dossier conservé si présents sur le doublon
        for field in (
            'contacts', 'matricule_ou_carte_etudiant', 'ecole_departement_classe',
            'groupe_sanguin_rhesus', 'personne_urgence_nom_contact', 'residence_actuelle',
        ):
            if not getattr(target, field) and getattr(source, field):
                setattr(target, field, getattr(source, field))
        target.save()
        source_label = f'{source.code_dossier} ({source.nom} {source.prenoms})'
        source.delete()

    log_audit(
        'FUSION_DOUBLONS',
        request.user,
        cible=target.code_dossier,
        details=f'Fusion de {source_label} vers {target.code_dossier} ({nb_moved} visite(s) transférée(s))',
        niveau='ALERTE',
    )
    return Response({
        'detail': f'Dossier fusionné avec succès dans {target.code_dossier}. {nb_moved} visite(s) rattachée(s).',
        'patient_conserve': PatientSerializer(target).data,
    })


@api_view(['GET'])
@permission_classes([role_required('ADMIN')])
def admin_audit_logs(request):
    action = request.query_params.get('action', '')
    role = request.query_params.get('role', 'TOUS')
    return Response(read_audit_logs(limit=150, action_filter=action, role_filter=role))


@api_view(['GET'])
@permission_classes([role_required('ADMIN', 'DIRECTION')])
def admin_schema_stats(request):
    """Compteurs temps réel des 12 tables exactes du MLDR."""
    tables = [
        {'table': 'CENTRE_SANTE', 'lignes': CentreSante.objects.count(), 'role': 'Multi-sites'},
        {'table': 'ROLE', 'lignes': Role.objects.count(), 'role': 'RBAC (7 profils)'},
        {'table': 'UTILISATEUR', 'lignes': Utilisateur.objects.count(), 'role': 'Comptes personnel'},
        {'table': 'AVIS_PATIENT', 'lignes': AvisPatient.objects.count(), 'role': 'Anonymes'},
        {'table': 'PATIENT', 'lignes': Patient.objects.count(), 'role': 'Sans constantes'},
        {'table': 'VISITE', 'lignes': Visite.objects.count(), 'role': 'Parcours patient'},
        {'table': 'DOCUMENT', 'lignes': Document.objects.count(), 'role': 'Impressions'},
        {'table': 'CONSULTATION', 'lignes': Consultation.objects.count(), 'role': '1:1 Visite'},
        {'table': 'EXAMEN_COMPLEMENTAIRE', 'lignes': ExamenComplementaire.objects.count(), 'role': 'Labo / MILDA / CDIP'},
        {'table': 'MEDICAMENT', 'lignes': Medicament.objects.count(), 'role': 'Catalogue'},
        {'table': 'PRESCRIPTION', 'lignes': Prescription.objects.count(), 'role': 'Conduite à tenir'},
        {'table': 'PRESTATION_FINANCIERE', 'lignes': PrestationFinanciere.objects.count(), 'role': 'Caisse FCFA'},
    ]
    return Response({'nombre_tables': len(tables), 'tables': tables})
