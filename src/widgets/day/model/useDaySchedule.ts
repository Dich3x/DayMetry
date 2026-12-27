import { useEffect, useReducer } from 'react'
import {
  autoEndDay,
  dayReminder,
  dueDayEnd,
  update,
  type DayReminder,
  type Journal,
} from '@/entities/journal'

async function notify(reminder: DayReminder) {
  const { at, kind, title } = reminder
  const tag = 'daymetry-' + kind
  const key = tag + '-notified'
  if (localStorage.getItem(key) === at || localStorage.getItem('daymetry-dismissed') === kind + at)
    return
  localStorage.setItem(key, at)
  const options = {
    tag,
    body: 'DayMetry · ' + at.slice(-5),
    icon: import.meta.env.BASE_URL + 'mark-192.png',
  }
  try {
    const worker = await navigator.serviceWorker?.getRegistration()
    if (worker?.active) await worker.showNotification(title, options)
    else {
      const notice = new Notification(title, options)
      notice.onclick = () => window.focus()
    }
  } catch {
    // Keep the in-app reminder if this browser cannot show a system notification.
    localStorage.removeItem(key)
  }
}

export function useDaySchedule(data: Journal) {
  const [tick, refresh] = useReducer((n: number) => n + 1, 0)
  useEffect(() => {
    const id = window.setTimeout(refresh, 60000 - (Date.now() % 60000))
    window.addEventListener('focus', refresh)
    window.addEventListener('pageshow', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearTimeout(id)
      window.removeEventListener('focus', refresh)
      window.removeEventListener('pageshow', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [tick])

  const now = Date.now()
  const due = dueDayEnd(data, now)
  const reminder = dayReminder(data, now)
  const permission = 'Notification' in window ? Notification.permission : undefined
  useEffect(() => {
    if (due !== undefined) void update((d) => autoEndDay(d, Date.now()))
  }, [due, tick])
  useEffect(() => {
    if (reminder && permission === 'granted') void notify(reminder)
  }, [reminder?.kind, reminder?.at, permission])

  return { reminder, permission, refresh }
}
