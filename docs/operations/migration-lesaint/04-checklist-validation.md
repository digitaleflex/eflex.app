# 04 — Checklist validation

A cocher pour chaque app migrée vers Coolify lesaint.

- [ ] URL publique répond 200 (ou 301 attendu www->apex)
- [ ] TLS valide (cert Coolify Proxy, pas d'erreur navigateur)
- [ ] Santé app : page login / page d'accueil / `/api/health` ou équivalent selon app
- [ ] Logs Coolify sans erreur bloquante (runtime + déploiement)
- [ ] DB restaurée : compte admin existant, données métier présentes (spot-check)
- [ ] Volumes persistants : uploads/storage/SQLite/backups visibles et inscriptibles
- [ ] Jobs : queue/scheduler démarrés une seule fois (pas de double scheduler)
- [ ] Webhooks : Facawa/FedaPay, Marvet360/GitHub testés si applicables
- [ ] Monitoring : entrée Uptime Kuma OK, logs Dozzle visibles
- [ ] DNS : `dig +short <domaine>` -> `169.58.240.214` (ou wildcard migré)
- [ ] Rollback testé mentalement : ancien compose démarrable, DNS re-pointable
- [ ] Ancien arrêté seulement après rodage (garder volumes 1-2 semaines)
