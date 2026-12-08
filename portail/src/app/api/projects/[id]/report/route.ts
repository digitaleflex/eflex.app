import { NextResponse } from 'next/server'
import { getSession } from '@/lib/session'
import { requireManagedProject } from '@/lib/tenant'
import { loadSiteReport, parseMonth, toSiteReportCsv } from '@/lib/site-report'

export const dynamic = 'force-dynamic'

/** Rapport d'exploitation mensuel d'un projet (#178, #338) : données collectées uniquement. `?month=AAAA-MM&format=json|csv`. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session?.user?.id) return NextResponse.json({ error: 'Non authentifié' }, { status: 401 })
  const { id } = await params
  const result = await requireManagedProject(session as never, id, { id: true, name: true })
  if ('response' in result) return result.response
  const search = new URL(request.url).searchParams
  const period = parseMonth(search.get('month'))
  if (!period) return NextResponse.json({ error: 'Mois invalide (format AAAA-MM).' }, { status: 400 })
  const format = search.get('format') ?? 'json'
  if (format !== 'json' && format !== 'csv') {
    return NextResponse.json({ error: 'Format invalide (json ou csv).' }, { status: 400 })
  }
  const report = await loadSiteReport(id, period)
  if (format === 'csv') {
    return new Response(`\uFEFF${toSiteReportCsv(report, result.project.name)}`, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="rapport-${period.month}.csv"`,
        'Cache-Control': 'no-store',
      },
    })
  }
  return NextResponse.json({ project: { id, name: result.project.name }, report }, { headers: { 'Cache-Control': 'no-store' } })
}
