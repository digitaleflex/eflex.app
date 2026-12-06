/**
 * Logique pure du formulaire « variables manquantes » (page projet en échec) : validation des champs
 * et construction de la requête d'enregistrement en lot. Aucune valeur n'est conservée ni journalisée.
 */

export interface MissingEnvInput {
  names: readonly string[]
  /** Valeurs saisies, par nom de variable. */
  values: Readonly<Record<string, string>>
}

export type MissingEnvValidation =
  | { ok: true; vars: Array<{ key: string; value: string }> }
  | { ok: false; errors: Record<string, string> }

/** Chaque variable manquante exige une valeur non vide (un secret vide ne corrigerait pas l'échec). */
export function validateMissingEnv({ names, values }: MissingEnvInput): MissingEnvValidation {
  const errors: Record<string, string> = {}
  const vars: Array<{ key: string; value: string }> = []
  for (const name of names) {
    const value = values[name] ?? ''
    if (value.trim() === '') {
      errors[name] = 'Saisissez une valeur.'
    } else {
      vars.push({ key: name, value })
    }
  }
  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, vars }
}

/** Corps de `POST /api/projects/[id]/env-vars/bulk`. `appId` cible une application en mode multi-applications. */
export function bulkBody(vars: Array<{ key: string; value: string }>, appId?: string): { vars: typeof vars; appId?: string } {
  return appId ? { vars, appId } : { vars }
}

/** Libellé du bouton selon le nombre de champs. */
export function submitLabel(count: number): string {
  return count > 1 ? 'Enregistrer les variables et relancer' : 'Enregistrer la variable et relancer'
}

/**
 * Sépare les variables encore à saisir de celles déjà enregistrées sur le projet (par exemple après une
 * sauvegarde réussie dont la relance a échoué) : on ne redemande jamais une valeur déjà fournie.
 */
export function splitMissingEnv(
  names: readonly string[],
  existingKeys: readonly string[],
): { toFill: string[]; saved: string[] } {
  const known = new Set(existingKeys)
  return {
    toFill: names.filter((name) => !known.has(name)),
    saved: names.filter((name) => known.has(name)),
  }
}
