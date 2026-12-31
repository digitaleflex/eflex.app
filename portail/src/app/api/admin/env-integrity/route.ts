import { NextResponse } from 'next/server'
import { requireAdminApi } from '@/lib/admin'
import { audit } from '@/lib/audit'
import { collectEnvIntegrity } from '@/lib/env-integrity'

export async function GET() {
  const guard = await requireAdminApi('admin.coolify.read')
  if ('response' in guard) return guard.response

  const session = guard.session
  const statuses = await collectEnvIntegrity()

  await audit({
    action: 'platform.env_integrity.view',
    actor: { id: session.user.id, email: session.user.email },
    target: { type: 'env-integrity', id: 'global' },
  }).catch(() => {})

  return NextResponse.json({ projects: statuses })
}