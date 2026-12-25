import { useState } from 'react'
import { update, removeGroup, saveGroup, type Journal } from '@/entities/journal'
import { AppearancePicker } from '@/shared/ui/AppearancePicker'
import { readAppearance } from '@/shared/lib/appearance'

export function GroupForm({
  data,
  groupId,
  done,
}: {
  data: Journal
  groupId: string
  done: (id?: string | null) => void
}) {
  const group = data.customGroups[groupId]
  const [error, warn] = useState('')
  return (
    <form
      data-editor
      className="panel box stack mt-5"
      onSubmit={async (e) => {
        e.preventDefault()
        const fd = new FormData(e.currentTarget)
        const name = String(fd.get('name')).trim()
        if (
          !name ||
          Object.values(data.customGroups).some(
            (g) => g !== group && g.name.toLowerCase() === name.toLowerCase(),
          )
        )
          return warn('Введите уникальное название группы.')
        const id = groupId || crypto.randomUUID()
        const appearance = readAppearance(fd)
        await update((d) =>
          saveGroup(d, id, { name, icon: appearance.icon, color: appearance.color ?? '#695aea' }),
        )
        done(id)
      }}
    >
      <h2>{group ? 'Изменить группу' : 'Новая группа'}</h2>
      <label>
        Название группы
        <input required name="name" defaultValue={group?.name} />
      </label>
      <AppearancePicker value={group} fallback="Folder" />
      {error && <p role="alert">{error}</p>}
      <button className="primary">{group ? 'Сохранить группу' : 'Создать группу'}</button>
      <button type="button" onClick={() => done()}>
        Отмена
      </button>
      {group && (
        <button
          type="button"
          className="danger"
          onClick={async () => {
            if (
              !confirm(
                'Удалить группу «' +
                  group.name +
                  '» и её цели? Занятия и история сохранятся. Основной станет первая из оставшихся групп.',
              )
            )
              return
            await update((d) => removeGroup(d, groupId))
            done(null)
          }}
        >
          Удалить группу
        </button>
      )}
    </form>
  )
}
