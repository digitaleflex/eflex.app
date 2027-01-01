# Changelog

All notable changes to the `eflex-cli` package will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2027-01-01

### Added
- **CLI initiale** avec 7 commandes : `detect`, `render`, `ls`, `status`, `logs`, `configure`, `whoami`
- **Configuration interactive** qui sauvegarde dans `~/.config/eflex/config.json`
- **Détection locale** via `pnpm detect` (packages/detector)
- **Rendu docker-compose** via `pnpm render` (packages/renderer)
- **Affichage colorisé** TTY selon la sortie terminal
- **Aide en ligne de commande** (`eflex help`)
- **Package published** sur npm (`eflex-cli@1.0.0`)

### Changed
- Refactored to avoid esbuild template literal issues
- Removed unused dependencies (`boxen`, `prompts`) from package.json
- Improved error handling and user messages

### Fixed
- Fixed npm publish script execution
- Fixed configuration persistence across sessions
- Fixed color support detection for non-TTY environments

### Deprecated
- None

### Removed
- Template literals causing esbuild transform errors

### Security
- None

## Future versions
- Completion bash/zsh
- Commande `events` pour suivi SSE temps réel
- Commande `health` pour vérification de santé