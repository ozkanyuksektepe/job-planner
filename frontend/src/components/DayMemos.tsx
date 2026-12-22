import { useMemos } from '../lib/hooks'
import MemoCard from './MemoCard'

/** Notes added on the notes page that day, under the day's own note. */
export default function DayMemos({ date }: { date: string }) {
  const { data: memos } = useMemos()
  return memos?.filter((m) => m.date === date).map((m) => <MemoCard key={m.id} memo={m} />)
}
