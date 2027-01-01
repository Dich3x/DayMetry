import { useEffect, useMemo, useReducer, useState } from 'react'
import {
  selectedTimers,
  dailySnapshot,
  autoEndDay,
  canStartDay,
  createDueRepeats,
  repeatsDue,
  today,
  dayReminder,
  dueDayEnd,
  hasOpenDay,
  pauseOutsideDay,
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
  const [visit, setVisit] = useState(Date.now)
  const [dismissed, dismiss] = useState<number>()
  useEffect(() => {
    function onReturn() {
      if (document.visibilityState === 'visible') setVisit(Date.now())
      refresh()
    }
    const id = window.setTimeout(refresh, 60000 - (Date.now() % 60000))
    window.addEventListener('focus', refresh)
    window.addEventListener('pageshow', onReturn)
    document.addEventListener('visibilitychange', onReturn)
    return () => {
      clearTimeout(id)
      window.removeEventListener('focus', refresh)
      window.removeEventListener('pageshow', onReturn)
      document.removeEventListener('visibilitychange', onReturn)
    }
  }, [tick])

  const now = Date.now()
  const date = today(new Date(now), data.timeZone)
  useEffect(() => {
    void dailySnapshot().catch(() => alert('Не удалось записать историю. Проверьте свободное место.'))
  }, [date])
  const generate = useMemo(() => repeatsDue(data, date), [data, date])
  useEffect(() => {
    if (generate) void update((d) => createDueRepeats(d, Date.now()))
  }, [generate, date, tick])
  const due = dueDayEnd(data, now)
  const outsideDay =
    !hasOpenDay(data) && selectedTimers(data).some((t) => t.intervals.at(-1)?.[1] === null)
  const reminder = dayReminder(data, now)
  const permission = 'Notification' in window ? Notification.permission : undefined
  useEffect(() => {
    if (due !== undefined) void update((d) => autoEndDay(d, Date.now()))
    else if (outsideDay) void update((d) => pauseOutsideDay(d, Date.now()))
  }, [due, outsideDay, tick])
  useEffect(() => {
    if (reminder && permission === 'granted') void notify(reminder)
  }, [reminder?.kind, reminder?.at, permission])

  // Recheck after a missed automatic bedtime. Navigation inside the app is not a new visit.
  const offerStart =
    canStartDay(data, visit) &&
    !data.pending &&
    (dismissed === undefined ||
      today(new Date(dismissed), data.timeZone) !== today(new Date(visit), data.timeZone))
  return { reminder, permission, refresh, offerStart, dismissStart: () => dismiss(visit) }
}
