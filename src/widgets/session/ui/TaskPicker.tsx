import './session-ui.css'
import { Hint, useHintLevel } from '@/shared/ui/Hint'
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Play,
  ListChecks,
  Sparkles,
} from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  sameActivity,
  groupOf,
  timerLabel,
  type Activity,
  type Journal,
  type TimerTask,
} from '@/entities/journal'
import { recommendations } from '@/features/recommendations'
import { Mark } from '@/shared/ui/AppearancePicker'
import { useEditing } from '@/shared/lib/editing'
import { taskTree, timerLevel } from '../model/taskTree'

export function TaskPicker({
  data,
  options,
  start,
  locked,
  switching,
}: {
  data: Journal
  options: Map<string, TimerTask>
  start: (item: Activity) => void
  locked: boolean
  switching: false | 'activity' | 'task'
}) {
  const editing = useEditing()
  const hintLevel = useHintLevel()
  const touch = useRef<{ x: number; y: number } | null>(null)
  const [path, setPath] = useState<string[]>([])
  const minute = Math.floor(Date.now() / 60000)
  const [kind, pick] = useState<'activity' | 'task'>()
  const chooseKind = !switching && data.catalog.length > 0
  const mode = switching || (chooseKind ? kind : 'task')
  const root = useMemo(
    () =>
      mode === 'task'
        ? taskTree(data, recommendations(data, new Date(minute * 60000), options))
        : taskTree(data),
    [data, options, minute, mode],
  )
  if (!mode)
    return (
      <section className="hero task-picker" aria-label="Таймер">
        <div className="flex items-center gap-2 font-semibold text-sm text-accent">
          <Clock3 size={18} /> Таймер
        </div>
        <h2 className="my-4">Чем займётесь?</h2>
        <div className="flex flex-wrap gap-3">
          <button className="primary" onClick={() => pick('activity')}>
            <Sparkles size={17} />
            Начать занятие
          </button>
          <button className="secondary" onClick={() => pick('task')}>
            <ListChecks size={17} />
            Начать задачу
          </button>
        </div>
        <Hint
          short="Можно вести занятие и задачу одновременно."
          detailed="Можно вести занятие и задачу одновременно. Пересекающееся время войдёт в общий итог один раз."
        />
      </section>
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
          <p className="meta max-w-sm">
            Выберите незавершённую задачу без подзадач. Проверьте время старта, зависимости и статус
            проекта.
          </p>
        ) : editing ? (
          <Hint
            short="Создайте первую задачу, чтобы начать отслеживать время."
            detailed="Создайте первую задачу, чтобы начать отслеживать время. Когда начнёте день, её можно будет запустить прямо здесь."
          />
        ) : (
          <p className="meta max-w-sm">Чтобы добавить задачу, включите редактирование.</p>
        )}
        {chooseKind && (
          <button className="link mt-5 mr-4" onClick={() => pick(undefined)}>
            Назад
          </button>
        )}
        {!data.timer && (
          <Link className={(locked ? 'secondary' : 'primary') + ' mt-5'} to="/tasks">
            К задачам <ArrowRight size={16} />
          </Link>
        )}
      </section>
    )
  const keys = trail.map((c) => c.key)
  const canGoBack = trail.length > 0 || chooseKind
  function back() {
    if (!trail.length) pick(undefined)
    setPath(keys)
  }
  function move(delta: number) {
    if (cards.length > 1)
      setPath([...keys, cards[(index + delta + cards.length) % cards.length].key])
  }
  const paused =
    card.item &&
    data.pausedTimers.find(
      (t) => (t.activity.taskId || t.standalone) && sameActivity(t.activity, card.item!),
    )
  const item = paused?.activity ?? card.item
  const override =
    item?.taskId && item.id && !keys.includes('activity:' + item.id)
      ? data.catalog.find((a) => a.id === item.id)
      : undefined
  const enter = () => {
    if (card.children.size) setPath([...keys, card.key, ''])
  }
  return (
    <section
      className="hero task-picker"
      aria-label={mode === 'task' ? 'Выбор задачи' : 'Выбор занятия'}
      aria-description={
        hintLevel === 'off'
          ? undefined
          : 'Листайте вправо или влево. Вверх — открыть, вниз — назад. Для запуска нажмите кнопку.'
      }
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.altKey || e.ctrlKey || e.metaKey) return
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault()
          move(e.key === 'ArrowLeft' ? -1 : 1)
        } else if ((e.key === 'Backspace' || e.key === 'ArrowDown') && canGoBack) {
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
        else if (dy < 0 && canGoBack) back()
      }}
    >
      <div className="flex items-center gap-3 text-accent font-semibold text-sm">
        {canGoBack ? (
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
          {item
            ? timerLabel(item)
            : (mode === 'task' ? 'Доступно задач · ' : 'Доступно занятий · ') + card.count}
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
      <Hint
        short="Листайте варианты влево или вправо, нажимайте «Выбрать» для перехода дальше."
        detailed="Смахните влево или вправо, чтобы листать варианты. Смахните вверх, чтобы открыть группу или проект, вниз — чтобы вернуться. Можно пользоваться стрелками клавиатуры или кнопками."
      />
    </section>
  )
}
