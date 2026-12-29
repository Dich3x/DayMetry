import './session-ui.css'
import { Hint, useHintLevel } from '@/shared/ui/Hint'
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, Clock3, Play } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { groupOf, timerLabel, type Activity, type Journal, type TimerTask } from '@/entities/journal'
import { recommendations } from '@/features/recommendations'
import { Mark } from '@/shared/ui/AppearancePicker'
import { useEditing } from '@/shared/lib/editing'
import { taskTree, timerLevel } from '../model/taskTree'

export function TaskPicker({
  data,
  options,
  start,
  locked,
}: {
  data: Journal
  options: Map<string, TimerTask>
  start: (item: Activity) => void
  locked: boolean
}) {
  const editing = useEditing()
  const hintLevel = useHintLevel()
  const touch = useRef<{ x: number; y: number } | null>(null)
  const [path, setPath] = useState<string[]>([])
  const minute = Math.floor(Date.now() / 60000)
  const root = useMemo(
    () => taskTree(data, recommendations(data, new Date(minute * 60000), options)),
    [data, options, minute],
  )
  const { trail, cards, index } = timerLevel(root, path)
  const card = cards[index]
  if (!card)
    return (
      <section className="hero timer-picker-empty" aria-label="Таймер">
        <div className="flex items-center gap-2 font-semibold text-sm text-accent">
          <Clock3 size={18} /> Таймер
        </div>
        <h2>{data.tasks.length ? 'Нет доступных задач' : 'Чем займётесь?'}</h2>
        {data.tasks.length ? (
          <p className="meta max-w-sm">Выберите незавершённую задачу без подзадач. Проверьте её зависимости и статус проекта.</p>
        ) : editing ? (
          <Hint short="Создайте первую задачу, чтобы начать отслеживать время." detailed="Создайте первую задачу, чтобы начать отслеживать время. Когда начнёте день, её можно будет запустить прямо здесь." />
        ) : (
          <p className="meta max-w-sm">Чтобы добавить задачу, включите редактирование.</p>
        )}
        {!data.timer && (
          <Link className={(locked ? "secondary" : "primary") + " mt-5"} to="/tasks">
            К задачам <ArrowRight size={16} />
          </Link>
        )}
      </section>
    )
  const keys = trail.map((c) => c.key)
  const back = () => setPath(keys)
  function move(delta: number) {
    if (cards.length > 1) setPath([...keys, cards[(index + delta + cards.length) % cards.length].key])
  }
  const paused = card.item && data.pausedTimers.find((t) => t.activity.taskId === card.item?.taskId)
  const item = paused?.activity ?? card.item
  const override =
    item?.id && !keys.includes('activity:' + item.id)
      ? data.catalog.find((a) => a.id === item.id)
      : undefined
  const enter = () => {
    if (card.children.size) setPath([...keys, card.key, ''])
  }
  return (
    <section
      className="hero task-picker"
      aria-label="Выбор задачи"
      aria-description={hintLevel === "off" ? undefined : "Листайте вправо или влево. Вверх — открыть, вниз — назад. Для запуска нажмите кнопку."}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.altKey || e.ctrlKey || e.metaKey) return
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault()
          move(e.key === 'ArrowLeft' ? -1 : 1)
        } else if ((e.key === 'Backspace' || e.key === 'ArrowDown') && trail.length) {
          e.preventDefault()
          back()
        } else if (e.key === 'ArrowUp' || (e.key === 'Enter' && e.target === e.currentTarget)) {
          e.preventDefault()
          if (!e.repeat) enter()
        }
      }}
      onTouchStart={(e) => {
        const point = e.touches[0]
        touch.current = e.touches.length === 1 ? { x: point.clientX, y: point.clientY } : null
      }}
      onTouchCancel={() => (touch.current = null)}
      onTouchEnd={(e) => {
        const origin = touch.current
        touch.current = null
        if (!origin) return
        const dx = origin.x - e.changedTouches[0].clientX
        const dy = origin.y - e.changedTouches[0].clientY
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 40) return
        if (Math.abs(dx) > Math.abs(dy)) move(Math.sign(dx))
        else if (dy > 0) enter()
        else if (dy < 0 && trail.length) back()
      }}
    >
      <div className="flex items-center gap-3 text-accent font-semibold text-sm">
        {trail.length ? (
          <button className="link" onClick={back}>
            <ArrowLeft size={16} />
            Назад
          </button>
        ) : (
          <span className="inline-flex items-center gap-2">
            <Clock3 size={17} />
            Таймер
          </span>
        )}
        {trail.length > 0 && (
          <span className="picker-trail min-w-0 [overflow-wrap:anywhere]">
            {trail.map((c) => c.title).join(' › ')}
          </span>
        )}
      </div>
      <div aria-live="polite" aria-atomic="true" className="my-4">
        <div className="meta picker-level flex items-center gap-2">
          <Mark item={card.mark} size={17} />
          {card.label}
          {paused && ' · На паузе'}
        </div>
        <h2>{card.title}</h2>
        {override && item && (
          <div className="meta">
            Учёт времени · {groupOf(item).name} › {override.title}
          </div>
        )}
        <div className="meta">
          {item ? timerLabel(item) : 'Доступно задач · ' + card.count}
          {card.reason && ' · ' + card.reason}
        </div>
      </div>
      <div className="flex items-center flex-wrap gap-4">
        <button
          key={card.item ? 'start' : 'enter'}
          className="primary"
          disabled={locked && !!card.item}
          onClick={() => (card.item ? start(card.item) : enter())}
        >
          {card.item ? (
            <>
              <Play size={16} fill="currentColor" />
              {paused ? 'Продолжить' : 'Начать'}
            </>
          ) : (
            <>
              Выбрать <ArrowRight size={17} />
            </>
          )}
        </button>
        {cards.length > 1 && (
          <div className="flex items-center gap-2">
            <button className="round" aria-label="Предыдущий вариант" onClick={() => move(-1)}>
              <ChevronLeft />
            </button>
            <span className="text-sm font-medium tabular-nums">
              {index + 1} из {cards.length}
            </span>
            <button className="round" aria-label="Следующий вариант" onClick={() => move(1)}>
              <ChevronRight />
            </button>
          </div>
        )}
      </div>
      <Hint short="Листайте варианты влево или вправо, нажимайте «Выбрать» для перехода дальше." detailed="Смахните влево или вправо, чтобы листать варианты. Смахните вверх, чтобы открыть группу или проект, вниз — чтобы вернуться. Можно пользоваться стрелками клавиатуры или кнопками." />
    </section>
  )
}
