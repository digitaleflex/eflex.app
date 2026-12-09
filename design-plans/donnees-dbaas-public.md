# Bases de données publiques (DBaaS) : preuves et plan

> Statut : proposition. Rien de public n'est exposé aujourd'hui : les bases sont privées
> (réseau interne de l'organisation) et aucune route ne renvoie d'URL de connexion.

## 1. Ce que l'instance Coolify sait faire (vérifié par sonde jetable, 2026-12-09)

Sonde réversible sur la prod (base créée, testée, supprimée ; 404 confirmé après suppression).

| Capacité | Résultat | Détail |
| --- | --- | --- |
| Exposition publique | ✅ | `POST /databases/postgresql` avec `is_public: true` et `public_port` → `external_db_url` renvoyée, port publié `0.0.0.0:<port>`. |
| Authentification | ✅ | SCRAM-SHA-256 (pas de mot de passe en clair sur le réseau). |
| Mot de passe généré | ✅ | 64 caractères, renvoyé en clair **une seule fois** à la création. |
| TLS | ❌ | `enable_ssl: false` ; la sonde `SSLRequest` répond `N` → trafic externe **en clair** (mot de passe protégé par SCRAM, données non chiffrées). |
| Allowlist IP | ❌ | Port Docker publié = ouvert à tous ; aucun champ de filtrage dans l'API Coolify. Seul un pare-feu hôte le permettrait, hors portail. |
| Rotation du mot de passe | ❌ | `PATCH /databases/{uuid}` avec `postgres_password` renvoie 200, mais le mot de passe réel **ne change pas** (vérifié 2026-12-09 : après redémarrage, l'ancien mot de passe est toujours accepté, le nouveau refusé). Non proposé dans l'interface. |
| Suppression | ✅ | `DELETE` → 200 puis 404. |

Conclusion : « public complet avec TLS + allowlist + rotation » n'est pas réalisable via
Coolify seul. Livrable honnête : **exposition publique opt-in**, avertissements explicites
(trafic non chiffré, ouvert à Internet), URL affichée une fois, port public désactivable.
La rotation du mot de passe est retirée du parcours tant que l'hébergement ne l'applique pas.

## 2. Modèle proposé

- `ProjectDatabase` : `publicExposed Boolean @default(false)`, `publicPort Int?`,
  `publicHost String?` (jamais l'URL complète avec mot de passe en base).
- La chaîne externe (avec mot de passe) n'est renvoyée qu'à l'activation ;
  les GET ne renvoient que `publicHost`, le port et l'état.
- Aucune rotation : l'hébergement ne l'applique pas (voir §1).

## 3. Routes

- `POST /api/projects/[id]/databases/[databaseId]/public` : `enable` / `disable`
  (`canManageProjects`, limiteur, audit `project.database.public`).
- `POST /api/organization/databases` : création avec `public: true` optionnel.
- Toutes classées dans le manifeste d'isolation locataire.

## 4. Limites à afficher dans l'interface

- Connexions externes non chiffrées (TLS absent chez l'hébergeur).
- Aucun filtrage IP côté portail : protéger par un mot de passe fort et une rotation.
- Pas de garantie de restauration côté externe sans test préalable.

## 5. Alternative plus sûre

Tunnel TLS (ex. `pgbouncer`/proxy TLS dédié devant la base) ou provider EFLEX-géré avec
certificats : à décider dans un ADR avant toute exposition publique durable.
