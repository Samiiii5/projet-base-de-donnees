from django.contrib import admin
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

admin.site.register(CentreSante)
admin.site.register(Role)
admin.site.register(Utilisateur)
admin.site.register(AvisPatient)
admin.site.register(Patient)
admin.site.register(Visite)
admin.site.register(Document)
admin.site.register(Consultation)
admin.site.register(ExamenComplementaire)
admin.site.register(Medicament)
admin.site.register(Prescription)
admin.site.register(PrestationFinanciere)
