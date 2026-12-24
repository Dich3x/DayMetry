import { useState } from 'react'
import { groups, update, type Journal } from '@/entities/journal'
import { AppearancePicker } from '@/shared/ui/AppearancePicker'
import { readAppearance } from '@/shared/lib/appearance'

export function GroupForm({ data, done }: { data: Journal; done: (id?: string) => void }) {
  const [error, warn] = useState('')
  return (
    <form
      className="panel box stack mt-5"
      onSubmit={async (e) => {
        e.preventDefault()
        const fd = new FormData(e.currentTarget)
        const name = String(fd.get('name')).trim()
        if (
          !name ||
          Object.values({ ...groups, ...data.customGroups }).some(
            (g) => g.name.toLowerCase() === name.toLowerCase(),
          )
        )
          return warn('Введите уникальное название группы.')
        const id = crypto.randomUUID()
        const appearance = readAppearance(fd)
        await update(
          (d) =>
            (d.customGroups[id] = { name, icon: appearance.icon, color: appearance.color ?? '#695aea' }),
        )
        done(id)
      }}
    >
      <h2>Новая группа</h2>
      <label>
        Название группы
        <input required name="name" />
      </label>
      <AppearancePicker fallback="Folder" />
      {error && <p role="alert">{error}</p>}
      <button className="primary">Создать группу</button>
      <button type="button" onClick={() => done()}>
        Отмена
      </button>
    </form>
  )
}
