import { z } from 'zod'
import { type Journal } from '../model/schema'
export const metadata = z.object({
  endpoint: z.string(),
  base: z.string().nullable(),
  pending: z.string().optional(),
  at: z.number().optional(),
  error: z.string().optional(),
  conflict: z.object({ revision: z.string(), data: z.unknown() }).optional(),
})
export type Meta = z.infer<typeof metadata>
export function endpoint(raw: string) {
  const url = new URL(raw)
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash)
    throw Error('Введите HTTPS-адрес без параметров и пароля.')
  return url.href.replace(/\/$/, '')
}
export async function exchange(meta: Meta, data: Journal) {
  const path = endpoint(meta.endpoint) + '/v1/journal'
  const res = await fetch(path, {
    credentials: 'include',
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
    method: meta.pending ? 'PUT' : 'GET',
    headers: { 'Content-Type': 'application/json' },
    body: meta.pending
      ? JSON.stringify({ operationId: meta.pending, baseRevision: meta.base, data })
      : undefined,
  })
  if (!res.ok && res.status !== 409) throw Error('HTTP ' + res.status)
  const body = z.object({ revision: z.string().min(1), data: z.unknown() }).parse(await res.json())
  return { ...body, conflict: res.status === 409 }
}
