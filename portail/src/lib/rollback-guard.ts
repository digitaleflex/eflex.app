export interface RollbackWarning {
  code: 'env_current' | 'db_not_restored' | 'volumes_unchanged'
  message: string
}

/** Avertissements honnêtes affichés avant un rollback (EPRO-06). */
export function rollbackWarnings(): RollbackWarning[] {
  return [
    {
      code: 'env_current',
      message: 'Les variables d’environnement actuelles seront utilisées.',
    },
    {
      code: 'db_not_restored',
      message: 'La base de données ne sera pas restaurée (migrations non annulées).',
    },
    {
      code: 'volumes_unchanged',
      message: 'Les volumes et la configuration compose/réseau restent inchangés.',
    },
  ]
}
