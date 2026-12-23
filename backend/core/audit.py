"""
Journal d'audit persistant (fichier JSONL) afin de tracer toutes les actions sensibles
tout en conservant strictement les 12 tables métier du MLDR en base de données.
"""

import json
from datetime import datetime, timezone
from pathlib import Path
from django.conf import settings


def _audit_path() -> Path:
    path = Path(settings.AUDIT_LOG_PATH)
    path.parent.mkdir(parents=True, exist_ok=True)
    return path


def log_audit(action: str, utilisateur=None, cible: str = '', details: str = '', niveau: str = 'INFO'):
    entry = {
        'timestamp': datetime.now(timezone.utc).isoformat(),
        'niveau': niveau,
        'action': action,
        'utilisateur': utilisateur.nom_complet if utilisateur else 'Anonyme',
        'identifiant': utilisateur.identifiant_connexion if utilisateur else '-',
        'role': utilisateur.role_code if utilisateur else '-',
        'centre': utilisateur.id_centre.nom_centre if (utilisateur and utilisateur.id_centre_id) else 'Multi-centres',
        'cible': cible,
        'details': details,
    }
    path = _audit_path()
    with path.open('a', encoding='utf-8') as f:
        f.write(json.dumps(entry, ensure_ascii=False) + '\n')


def read_audit_logs(limit: int = 120, action_filter: str = '', role_filter: str = ''):
    path = _audit_path()
    if not path.exists():
        return []
    entries = []
    with path.open('r', encoding='utf-8') as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            try:
                item = json.loads(line)
            except json.JSONDecodeError:
                continue
            if action_filter and action_filter.lower() not in item.get('action', '').lower():
                continue
            if role_filter and role_filter != 'TOUS' and item.get('role') != role_filter:
                continue
            entries.append(item)
    entries.reverse()
    return entries[:limit]
