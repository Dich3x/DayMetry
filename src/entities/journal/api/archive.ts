import { z } from 'zod'
import { attachments } from '../model/documents'
import { validate, type Journal } from '../model/schema'
import { getFile } from './documents'

function encode(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(reader.error)
    reader.onload = () => resolve(String(reader.result).split(',')[1])
    reader.readAsDataURL(blob)
  })
}
const archive = z.object({
  version: z.union([z.literal(1), z.literal(2)]),
  data: z.unknown().transform(validate),
  files: z
    .array(z.object({ id: z.string(), content: z.union([z.literal(''), z.base64()]) }))
    .default([]),
  unavailable: z.array(z.string()).default([]),
})
export async function exportJournal(data: Journal) {
  const files = []
  const unavailable: string[] = []
  for (const file of attachments(data.projectPages)) {
    const stored = await getFile(file.id)
    if (!stored) {
      unavailable.push(file.id)
      continue
    }
    if (stored.blob.size !== file.size) throw Error('Размер файла отличается от сохранённого')
    files.push({ id: file.id, content: await encode(stored.blob) })
  }
  return JSON.stringify({ version: 2, data, files, unavailable })
}
export function importJournal(json: string) {
  const { data, files, unavailable } = archive.parse(JSON.parse(json))
  const sizes = new Map(attachments(data.projectPages).map((f) => [f.id, f.size]))
  const decoded = files.map((f) => {
    const bytes = Uint8Array.from(atob(f.content), (char) => char.charCodeAt(0))
    if (sizes.get(f.id) !== bytes.length) throw Error('Вложение повреждено')
    sizes.delete(f.id)
    return { id: f.id, blob: new Blob([bytes], { type: 'application/octet-stream' }) }
  })
  for (const id of unavailable) {
    if (!sizes.delete(id)) throw Error('Неизвестный идентификатор вложения')
  }
  if (sizes.size) throw Error('Копия не содержит всех вложений')
  return { data, files: decoded, unavailable }
}
