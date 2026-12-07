import { describe, expect, it, vi } from 'vitest'
import { pushEnvironmentVariables, type EnvSender } from '@/lib/env-sync'

describe('env-sync', () => {
  it('pousse chaque entrée et réussit quand tout passe', async () => {
    const sender = vi.fn<EnvSender>(async () => ({ ok: true }))
    const entries = [
      { key: 'A', value: '1' },
      { key: 'B', value: '2', buildtime: true },
      { key: 'C', value: '3' },
    ]
    const result = await pushEnvironmentVariables('app-1', entries, sender)
    expect(result).toEqual({ ok: true })
    expect(sender).toHaveBeenCalledTimes(3)
    expect(sender).toHaveBeenCalledWith('app-1', 'A', '1', false)
    expect(sender).toHaveBeenCalledWith('app-1', 'B', '2', true)
  })

  it('retourne la première erreur avec sa clé', async () => {
    const sender: EnvSender = async (_appId, key) =>
      key === 'KO' ? { error: 'boom' } : ({ ok: true })
    const result = await pushEnvironmentVariables(
      'app-1',
      [{ key: 'OK', value: '1' }, { key: 'KO', value: '2' }],
      sender,
      1,
    )
    expect(result).toEqual({ error: { key: 'KO', message: 'boom' } })
  })

  it("n'envoie rien d'autre après un échec en série", async () => {
    const sender = vi.fn<EnvSender>(async (_appId, key) =>
      key === 'KO' ? { error: 'boom' } : ({ ok: true }),
    )
    await pushEnvironmentVariables(
      'app-1',
      [{ key: 'KO', value: '0' }, { key: 'SUIVANT', value: '1' }],
      sender,
      1,
    )
    expect(sender).toHaveBeenCalledTimes(1)
  })

  it('ne dépasse jamais la concurrence demandée', async () => {
    let inFlight = 0
    let maxInFlight = 0
    const sender: EnvSender = async () => {
      inFlight += 1
      maxInFlight = Math.max(maxInFlight, inFlight)
      await new Promise((resolve) => setTimeout(resolve, 5))
      inFlight -= 1
      return { ok: true }
    }
    const entries = Array.from({ length: 10 }, (_, index) => ({ key: `K${index}`, value: 'v' }))
    const result = await pushEnvironmentVariables('app-1', entries, sender, 3)
    expect(result).toEqual({ ok: true })
    expect(maxInFlight).toBeLessThanOrEqual(3)
    expect(maxInFlight).toBeGreaterThan(1)
  })

  it('liste vide : ok sans aucun appel', async () => {
    const sender = vi.fn<EnvSender>(async () => ({ ok: true }))
    expect(await pushEnvironmentVariables('app-1', [], sender)).toEqual({ ok: true })
    expect(sender).not.toHaveBeenCalled()
  })
})
