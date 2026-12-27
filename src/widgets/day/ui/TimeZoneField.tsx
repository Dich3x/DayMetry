import { Globe } from 'lucide-react'
import { useMemo } from 'react'
import { deviceTimeZone, zonedTime } from '@/entities/journal'

const cities: Record<string, string> = {
  'Europe/Kaliningrad': 'Калининград',
  'Europe/Minsk': 'Минск',
  'Europe/Moscow': 'Москва',
  'Europe/Samara': 'Самара',
  'Europe/Volgograd': 'Волгоград',
  'Europe/Astrakhan': 'Астрахань',
  'Europe/Saratov': 'Саратов',
  'Asia/Yekaterinburg': 'Екатеринбург',
  'Asia/Almaty': 'Алматы',
  'Asia/Tashkent': 'Ташкент',
  'Asia/Bishkek': 'Бишкек',
  'Asia/Omsk': 'Омск',
  'Asia/Novosibirsk': 'Новосибирск',
  'Asia/Krasnoyarsk': 'Красноярск',
  'Asia/Irkutsk': 'Иркутск',
  'Asia/Yakutsk': 'Якутск',
  'Asia/Vladivostok': 'Владивосток',
  'Asia/Magadan': 'Магадан',
  'Asia/Kamchatka': 'Камчатка',
}

function options(now: number, device: string, saved: string) {
  const zones = new Set([
    'UTC',
    device,
    ...(Intl.supportedValuesOf?.('timeZone') ?? Object.keys(cities)),
  ])
  if (saved) zones.add(saved)
  return Array.from(zones, (id) => {
    const time = zonedTime(now, id)
    return {
      id,
      name: cities[id] ?? id.replaceAll('_', ' '),
      offset: time.offset,
      order: time.offsetNanoseconds,
    }
  })
    .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'ru'))
    .map(({ id, name, offset }) => (
      <option key={id} value={id}>
        UTC{offset} · {name}
      </option>
    ))
}

export function TimeZoneField({
  value,
  saved,
  change,
}: {
  value: string
  saved: string
  change: (zone: string) => void
}) {
  const device = deviceTimeZone()
  const now = Date.now()
  const here = zonedTime(now, value || device)
  const hour = Math.floor(now / 3600000)
  const choices = useMemo(() => options(hour * 3600000, device, saved), [hour, device, saved])
  return (
    <div className="grid items-end gap-2 sm:grid-cols-2 sm:gap-4">
      <div className="min-w-0">
        <label className="mb-2 flex items-center gap-2 font-medium" htmlFor="timeZone">
          <Globe size={17} className="text-accent" /> Часовой пояс
        </label>
        <select id="timeZone" value={value} onChange={(e) => change(e.target.value)}>
          <option value="">По устройству · {cities[device] ?? device}</option>
          {choices}
        </select>
      </div>
      <div className="flex flex-wrap items-baseline gap-x-2 tabular-nums sm:pb-2">
        <b>Сейчас {here.toPlainTime().toString({ smallestUnit: 'minute' })}</b>
        <small>
          {here.toPlainDate().toString().split('-').reverse().join('.')} · UTC{here.offset}
        </small>
      </div>
    </div>
  )
}
