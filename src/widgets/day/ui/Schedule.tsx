import { Hint } from '@/shared/ui/Hint'
import { AlarmClockCheck, Bell, Check, Moon, Sunrise, X } from 'lucide-react'
import { useState } from 'react'
import { dueDayEnd, saveDaySchedule, update, type DaySchedule, type Journal } from '@/entities/journal'
import { TimeZoneField } from './TimeZoneField'

const fields = [
  ['morning', 'Напомнить о начале дня', Sunrise],
  ['evening', 'Напомнить о конце дня', Moon],
  ['autoEnd', 'Автоматическое завершение дня', AlarmClockCheck],
] as const

export function Schedule({
  data,
  permission,
  refresh,
}: {
  data: Journal
  permission?: NotificationPermission
  refresh: () => void
}) {
  const [draft, setDraft] = useState<DaySchedule>()
  const [saved, setSaved] = useState(false)
  const [failed, setFailed] = useState(false)
  const { morning, evening, autoEnd, timeZone } = draft ?? data
  const endChanged = autoEnd !== data.autoEnd || timeZone !== data.timeZone
  const dirty = morning !== data.morning || evening !== data.evening || endChanged
  const immediate = endChanged && dueDayEnd({ ...data, autoEnd, timeZone }, Date.now()) !== undefined

  function change(key: keyof DaySchedule, value: string) {
    setDraft({ morning, evening, autoEnd, timeZone, [key]: value })
    setSaved(false)
  }

  async function allowNotifications() {
    try {
      await Notification.requestPermission()
      refresh()
    } catch {
      setFailed(true)
    }
  }

  return (
    <form
      className="panel box stack"
      data-editor={dirty ? '' : undefined}
      onSubmit={async (event) => {
        event.preventDefault()
        if (!dirty) return
        await update((d) => saveDaySchedule(d, { morning, evening, autoEnd, timeZone }, Date.now()))
        setDraft(undefined)
        setSaved(true)
      }}
    >
      <div>
        <h2>Расписание дня</h2>
        <small className="mt-1">Напоминания и отбой работают по выбранному часовому поясу.</small>
        <Hint short="Чтобы отключить действие, оставьте время пустым." detailed="Чтобы отключить действие, оставьте его время пустым. Например, очистите время отбоя, если предпочитаете завершать день вручную." />
      </div>
      <TimeZoneField
        value={timeZone}
        saved={data.timeZone}
        change={(zone) => change('timeZone', zone)}
      />
      <div className="grid gap-4 md:grid-cols-3">
        {fields.map(([key, title, Icon]) => {
          const value = (draft ?? data)[key]
          return (
            <div key={key} className="flex flex-col justify-end gap-2">
              <label className="flex items-center gap-2 font-medium" htmlFor={key}>
                <Icon size={17} className="shrink-0 text-accent" />
                {title}
              </label>
              <div className="flex items-center gap-1">
                <input
                  type="time"
                  id={key}
                  value={value}
                  onChange={(e) => change(key, e.target.value)}
                />
                {value && (
                  <button
                    className="round shrink-0"
                    type="button"
                    aria-label={'Очистить поле «' + title + '»'}
                    onClick={() => change(key, '')}
                  >
                    <X />
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>
      <Hint short="Отбой после полуночи может относиться к следующей ночи." detailed="Если вы встали в 08:00, отбой в 01:00 относится к следующей ночи." />
      <small>При автоматическом завершении дня занятия завершатся, а таймеры задач встанут на паузу. Время работы сохранится в истории.</small>
      {immediate && (
        <p role="alert">
          Выбранное время уже прошло. Если сохранить расписание, день завершится сейчас.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button className="primary" disabled={!dirty}>
          {immediate ? 'Сохранить и завершить день' : 'Сохранить расписание'}
        </button>
        {saved && (
          <span className="flex items-center gap-1 text-accent" role="status">
            <Check size={16} /> Расписание сохранено
          </span>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] pt-4">
        <div className="basis-64 grow">
          <b>Уведомления браузера</b>
          <small className="mt-1">
            {permission === 'granted'
              ? 'Включены на этом устройстве.'
              : permission === 'denied'
                ? 'Заблокированы в настройках браузера. Напоминания появятся в приложении.'
                : !permission || failed
                  ? 'Недоступны в этом браузере. Напоминания появятся в приложении.'
                  : 'Напоминания видны в приложении. Можно также разрешить системные уведомления.'}{' '}
            Если приложение закрыто, оно проверит расписание при следующем запуске.
          </small>
        </div>
        {permission === 'default' && !failed && (
          <button type="button" className="secondary" onClick={allowNotifications}>
            <Bell size={16} /> Разрешить уведомления
          </button>
        )}
      </div>
    </form>
  )
}
