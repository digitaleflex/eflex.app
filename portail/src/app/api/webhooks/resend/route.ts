import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { allowIp } from '@/lib/rate-limit'
import { verifyResendWebhook } from '@/lib/resend-webhook'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

interface ResendEvent {
  type?: string
  data?: { email_id?: string; to?: string[] | string; subject?: string }
}

function firstRecipient(value: string[] | string | undefined): string | null {
  if (typeof value === 'string') return value.trim() || null
  if (Array.isArray(value)) return value.find((v) => typeof v === 'string' && v.trim())?.trim() ?? null
  return null
}

/**
 * Réception des événements Resend. Signature Svix vérifiée avant toute interprétation.
 * On journalise un identifiant (pas d'adresse en clair dans les logs) et on persiste
 * l'événement pour le tableau de bord délivrabilité admin (#351).
 */
export async function POST(request: NextRequest) {
  const body = await request.text()
  if (!(await allowIp(request, 'webhook:resend', 120, 60_000))) {
    return NextResponse.json({ error: 'Trop de demandes.' }, { status: 429 })
  }
  const valid = verifyResendWebhook(
    body,
    {
      id: request.headers.get('svix-id'),
      timestamp: request.headers.get('svix-timestamp'),
      signature: request.headers.get('svix-signature'),
    },
    process.env.RESEND_WEBHOOK_SECRET || '',
  )

  if (!valid) {
    return NextResponse.json({ error: 'Signature invalide.' }, { status: 401 })
  }

  let event: ResendEvent
  try {
    event = JSON.parse(body) as ResendEvent
  } catch {
    return NextResponse.json({ error: 'Corps invalide.' }, { status: 400 })
  }

  const type = event.type ?? 'inconnu'
  const emailId = event.data?.email_id ?? null
  const recipient = firstRecipient(event.data?.to)
  const subject = typeof event.data?.subject === 'string' ? event.data.subject.slice(0, 200) : null

  if (type === 'email.bounced' || type === 'email.complained') {
    console.warn(`[eflex/webhook/resend] ${type} email_id=${emailId ?? '-'}`)
  } else {
    console.info(`[eflex/webhook/resend] ${type} email_id=${emailId ?? '-'}`)
  }

  try {
    await prisma.emailDeliveryEvent.create({
      data: { provider: 'resend', eventType: type, emailId, recipient, subject },
    })
  } catch (error) {
    // Ne jamais bloquer le webhook Resend pour un problème de stockage local.
    console.error('[eflex/webhook/resend] persistance événement impossible', error)
  }

  return NextResponse.json({ received: true })
}
