# Security Policy

## Versions prises en charge

Seule la dernière version publiée de la plateforme E-FLEX (branche `main`, tag SemVer courant) reçoit des correctifs de sécurité. Les versions antérieures ne sont pas maintenues.

| Version | Supportée |
|---|---|
| Dernière release `1.x` | :white_check_mark: |
| Releases antérieures | :x: |

## Signaler une vulnérabilité

**Ne pas ouvrir d'issue publique contenant des détails exploitables.**

Utiliser le signalement privé de GitHub : <https://github.com/digitaleflex/eflex.app/security/advisories/new>. Si ce canal n'est pas disponible, contacter directement l'équipe de la plateforme par un moyen privé déjà connu, sans publier de détails.

Merci d'inclure :

- la description de la vulnérabilité et son impact supposé ;
- les étapes de reproduction (URL, requête, rôle/organisation de test) ;
- la version ou le commit examiné ;
- les traces ou captures utiles, **sans secret ni donnée client réelle**.

## Ce à quoi vous attendre

- Accusé de réception sous 3 jours ouvrés.
- Évaluation et réponse initiale sous 10 jours ouvrés.
- Une coordination de divulgation avant toute publication, et une mention créditant le signalement si vous le souhaitez.

## Périmètre

Sont concernés : le portail (`portail/`), l'API et le worker, l'isolation des organisations, l'authentification et les sessions, les webhooks, la gestion des secrets et des déploiements. Voir `docs/security/`.

Sont hors périmètre : les applications clientes déployées par la plateforme, les dépendances tierces (signaler en amont), et les rapports automatisés sans impact démontré.
