import { requireAdminPage } from '@/lib/admin'
import { PageHeader } from '@/components/page-header'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { collectEnvIntegrity } from '@/lib/env-integrity'

export const metadata = { title: 'Intégrité des variables — Administration' }
export const dynamic = 'force-dynamic'

export default async function EnvIntegrityPage() {
  await requireAdminPage('admin.coolify.read')
  const statuses = await collectEnvIntegrity()

  const totalAnomalies = statuses.reduce(
    (sum, s) => sum + s.anomalies.length + s.emptyValues,
    0,
  )

  return (
    <div className="space-y-6">
      <PageHeader
        title="Intégrité des variables d'environnement"
        description="Vue par projet des anomalies détectées dans Coolify (doublons, valeurs vides)."
      />

      <Card>
        <CardHeader>
          <h3 className="text-base font-semibold">Résumé</h3>
        </CardHeader>
        <CardContent>
          <p className="text-sm">
            {statuses.length} projet(s) avec application Coolify.{' '}
            {totalAnomalies === 0
              ? 'Aucune anomalie détectée.'
              : `${totalAnomalies} anomalie(s) détectée(s).`}
          </p>
        </CardContent>
      </Card>

      <div className="space-y-4">
        {statuses.map((s) => (
          <Card key={s.projectId}>
            <CardHeader>
              <h3 className="text-base font-semibold">{s.projectName}</h3>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p>
                UUID Coolify : <code className="font-mono">{s.coolifyAppId}</code>
              </p>
              {s.error ? (
                <p className="text-destructive">Erreur : {s.error}</p>
              ) : (
                <>
                  <p>
                    {s.totalEntries} entrée(s), {s.uniqueKeys} clé(s) unique(s).
                    {s.duplicates > 0 && ` ${s.duplicates} doublon(s).`}
                    {s.emptyValues > 0 && ` ${s.emptyValues} valeur(s) vide(s).`}
                  </p>
                  {s.anomalies.length > 0 && (
                    <ul className="list-disc pl-5 text-destructive">
                      {s.anomalies.map((a, i) => (
                        <li key={i}>{a}</li>
                      ))}
                    </ul>
                  )}
                  {s.anomalies.length === 0 && s.emptyValues === 0 && (
                    <p className="text-success">Aucune anomalie.</p>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}