# INP-HB Santé — Application de Gestion des Patients (Centres Centre & Nord)

Application web full-stack conforme au **Cahier des Charges Final** des Centres Médicaux de l'Institut National Polytechnique Félix Houphouët-Boigny (Yamoussoukro, 24h/24 et 7j/7).

## Stack technique

- **Frontend (`frontend/`)** : React 19 + Vite + Tailwind CSS v4 + Recharts + Lucide Icons
- **Backend (`backend/`)** : Django + Django REST Framework + Auth par jeton signé & RBAC strict
- **Base de données** : Schéma relationnel figé à **12 tables exactes** — SQLite en développement local, prêt pour **PostgreSQL (port 5432)** via `.env`

## Les 12 tables exactes du MLDR

1. `centre_sante` (`CENTRE_SANTE`)
2. `role` (`ROLE`)
3. `utilisateur` (`UTILISATEUR`)
4. `avis_patient` (`AVIS_PATIENT` — strictement anonyme, sans FK vers `PATIENT`)
5. `patient` (`PATIENT` — **aucune constante physique** en base)
6. `visite` (`VISITE`)
7. `document` (`DOCUMENT`)
8. `consultation` (`CONSULTATION` — relation 1:1 UNIQUE avec `VISITE`)
9. `examen_complementaire` (`EXAMEN_COMPLEMENTAIRE` — 7 spécialités, cotation B, MILDA, CDIP/VIH)
10. `medicament` (`MEDICAMENT`)
11. `prescription` (`PRESCRIPTION` — unicité `(id_consultation, id_medicament)`)
12. `prestation_financiere` (`PRESTATION_FINANCIERE` — part patient / part structure en FCFA)

## Lancer le projet en local

### 1. Backend Django

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python manage.py migrate
python manage.py seed_inphb
python manage.py runserver 8000
```

> Pour basculer vers **PostgreSQL (port 5432)**, copiez `backend/.env.example` vers `backend/.env` et renseignez `DB_ENGINE=postgresql`, `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`.

### 2. Frontend React

```bash
cd frontend
npm install
npm run dev
```

Ouvrez ensuite `http://localhost:5173`.

## Comptes de démonstration (mot de passe : `inphb2026`)

| Profil | Identifiant | Accès & cloisonnement |
|---|---|---|
| Accueil / Aide-soignant | `accueil.centre` | Recherche anti-doublon, fiche patient, orientation (sans diagnostic) |
| Médecin / ORL / Dentiste | `dr.konan` | Consultation, historique, labo, prescriptions, billet d'absence |
| Laboratoire | `labo.centre` | 7 spécialités, cotation B, MILDA, CDIP (sans diagnostic) |
| Pharmacie | `pharma.centre` | Conduite à tenir & délivrance (sans diagnostic) |
| Caisse | `caisse.centre` | Facturation FCFA & part structure (**zéro donnée médicale**) |
| Direction | `direction` | Multi-centres, 7 tranches d'âge, Tableaux 42–45, avis |
| Administrateur | `admin` | Comptes, fusion de doublons, journal d'audit, suivi 12 tables |
