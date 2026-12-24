import { TaskList } from '@/widgets/task-list'
import { type Journal, type Activity } from '@/entities/journal'
export function Tasks({ data, start }: { data: Journal; start: (a: Activity) => void }) {
  return <TaskList data={data} start={start} />
}
