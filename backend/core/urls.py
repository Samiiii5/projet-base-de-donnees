from django.urls import path
from . import views

urlpatterns = [
    # Référentiels & Auth
    path('referentiels/', views.referentiels, name='referentiels'),
    path('auth/demo-accounts/', views.demo_accounts, name='demo-accounts'),
    path('auth/login/', views.login_view, name='login'),
    path('auth/demo-login/', views.demo_login_view, name='demo-login'),
    path('auth/me/', views.me_view, name='me'),

    # Module 1 : Accueil
    path('patients/search/', views.patients_search, name='patients-search'),
    path('patients/', views.patients_list_create, name='patients-list-create'),
    path('patients/<int:pk>/', views.patient_detail, name='patient-detail'),
    path('patients/<int:pk>/historique-medical/', views.patient_historique_medical, name='patient-historique-medical'),
    path('visites/', views.visites_list_create, name='visites-list-create'),
    path('visites/<int:pk>/statut/', views.visite_update_statut, name='visite-update-statut'),

    # Module 2 : Praticien (Médecin, ORL, Dentiste)
    path('praticien/file-attente/', views.praticien_queue, name='praticien-queue'),
    path('consultations/', views.consultations_list_create, name='consultations-list-create'),
    path('medicaments/', views.medicaments_list_create, name='medicaments-list-create'),
    path('documents/', views.documents_create, name='documents-create'),

    # Module 3 : Laboratoire
    path('laboratoire/examens/', views.examens_list_create, name='labo-examens'),
    path('laboratoire/examens/<int:pk>/', views.examen_validate, name='labo-examen-validate'),

    # Module 4 : Pharmacie
    path('pharmacie/prescriptions/', views.pharmacie_prescriptions, name='pharmacie-prescriptions'),
    path('pharmacie/prescriptions/<int:pk>/delivrer/', views.pharmacie_delivrer, name='pharmacie-delivrer'),
    path('pharmacie/top-medicaments/', views.pharmacie_top_medicaments, name='pharmacie-top-medicaments'),

    # Module 5 : Caisse (strictement non médical)
    path('caisse/visites/', views.caisse_visites, name='caisse-visites'),
    path('caisse/prestations/', views.caisse_prestations, name='caisse-prestations'),
    path('caisse/recettes-jour/', views.caisse_recettes_jour, name='caisse-recettes-jour'),

    # Module 6 : Direction
    path('direction/dashboard/', views.direction_dashboard, name='direction-dashboard'),

    # Module 7 : Administration & Avis patients anonymes
    path('avis-patients/', views.avis_patients_view, name='avis-patients'),
    path('admin/utilisateurs/', views.admin_utilisateurs_list_create, name='admin-utilisateurs'),
    path('admin/utilisateurs/<int:pk>/', views.admin_utilisateur_update, name='admin-utilisateur-update'),
    path('admin/doublons/', views.admin_doublons_detect, name='admin-doublons'),
    path('admin/doublons/fusionner/', views.admin_doublons_fusionner, name='admin-doublons-fusionner'),
    path('admin/audit/', views.admin_audit_logs, name='admin-audit'),
    path('admin/schema-stats/', views.admin_schema_stats, name='admin-schema-stats'),
]
