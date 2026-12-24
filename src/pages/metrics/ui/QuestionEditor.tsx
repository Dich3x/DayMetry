import { ArrowDown, ArrowUp, X } from 'lucide-react'
import { type Field } from '@/entities/journal'
type Questions = Field['questions']
export const newQuestion = () => ({
  text: '',
  options: [
    { label: 'Да', score: 1 },
    { label: 'Нет', score: 0 },
  ],
})
export function QuestionEditor({
  questions,
  change,
}: {
  questions: Questions
  change: (q: Questions) => void
}) {
  function edit(i: number, fn: (q: Questions[number]) => void) {
    const next = structuredClone(questions)
    fn(next[i])
    change(next)
  }
  function move(i: number, delta: number) {
    const next = questions.slice()
    next.splice(i + delta, 0, next.splice(i, 1)[0])
    change(next)
  }
  return (
    <div className="stack">
      {questions.map((q, i) => (
        <fieldset key={i} className="stack">
          <div className="heading">
            <b>Вопрос {i + 1}</b>
            <div>
              <button
                type="button"
                className="round"
                disabled={!i}
                aria-label="Выше"
                onClick={() => move(i, -1)}
              >
                <ArrowUp />
              </button>
              <button
                type="button"
                className="round"
                disabled={i === questions.length - 1}
                aria-label="Ниже"
                onClick={() => move(i, 1)}
              >
                <ArrowDown />
              </button>
              <button
                type="button"
                className="round"
                disabled={questions.length < 2}
                aria-label="Удалить вопрос"
                onClick={() => change(questions.filter((_, j) => i !== j))}
              >
                <X />
              </button>
            </div>
          </div>
          <input
            required
            placeholder="Текст вопроса"
            value={q.text}
            onChange={(e) => edit(i, (d) => (d.text = e.target.value))}
          />
          {q.options.map((o, j) => (
            <div className="answer" key={j}>
              <label>
                Ответ
                <input
                  required
                  placeholder="Вариант"
                  value={o.label}
                  onChange={(e) => edit(i, (d) => (d.options[j].label = e.target.value))}
                />
              </label>
              <label>
                Баллы
                <input
                  required
                  type="number"
                  step="any"
                  key={o.label + i + j}
                  defaultValue={o.score}
                  onChange={(e) => edit(i, (d) => (d.options[j].score = e.target.valueAsNumber))}
                />
              </label>
              <button
                type="button"
                aria-label="Убрать ответ"
                disabled={q.options.length < 3}
                className="round"
                onClick={() => edit(i, (d) => d.options.splice(j, 1))}
              >
                <X />
              </button>
            </div>
          ))}
          <button
            className="link"
            type="button"
            onClick={() => edit(i, (d) => d.options.push({ label: '', score: 0 }))}
          >
            + Вариант ответа
          </button>
        </fieldset>
      ))}
      <button type="button" className="secondary" onClick={() => change([...questions, newQuestion()])}>
        + Вопрос
      </button>
    </div>
  )
}
