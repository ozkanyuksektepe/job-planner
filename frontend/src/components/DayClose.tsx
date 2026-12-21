import { useState } from 'react'
import { Check, MoonStar, X } from 'lucide-react'
import type { Task } from '../lib/api'
import { addDays, formatShortDate, parseKey, toKey, todayKey } from '../lib/dates'
import { useUpdateWithUndo } from '../lib/hooks'
import { STATUS_DOT, STATUS_LABEL, isClosed } from '../lib/tasks'
import Modal from './Modal'
import { Button, cn } from './ui'

/** Today's page suggests closing the day from this hour on. */
const EVENING_HOUR = 17
const CLOSED_KEY = (date: string) => `jobplanner.dayClosed.${date}`

/**
 * "Günü kapat": a summary of the day and its open tasks, to move the chosen ones on
 * (today's to tomorrow, an earlier day's to today). Today's page offers it in the evening,
 * an earlier day's page whenever tasks were left open; a ghost button is always there.
 */
export default function DayClose({ date, tasks }: { date: string; tasks: Task[] }) {
  const today = todayKey()
  const [open, setOpen] = useState(false)
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(CLOSED_KEY(date)) === '1')

  const openTasks = tasks.filter((t) => !isClosed(t.status))
  if (date > today || openTasks.length === 0) return null

  const isToday = date === today
  const suggest = !dismissed && (!isToday || new Date().getHours() >= EVENING_HOUR)
  const dismiss = () => {
    localStorage.setItem(CLOSED_KEY(date), '1')
    setDismissed(true)
  }

  return (
    <>
      {suggest ? (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-accent-100 bg-accent-50 px-4 py-3">
          <MoonStar className="size-4 shrink-0 text-accent-600" />
          <p className="min-w-0 flex-1 text-[13px] text-zinc-700">
            <b className="font-semibold text-zinc-900">{isToday ? 'Gün bitiyor.' : 'Bu gün kapanmadı.'}</b>{' '}
            {openTasks.length} görev açık kaldı.
          </p>
          <Button size="sm" variant="primary" onClick={() => setOpen(true)}>
            Günü kapat
          </Button>
          <button
            onClick={dismiss}
            className="rounded-md p-1 text-zinc-400 hover:bg-zinc-900/5 hover:text-zinc-700"
            aria-label="Gizle"
            title="Bu gün için gizle"
          >
            <X className="size-4" />
          </button>
        </div>
      ) : (
        <div className="-mt-3 flex justify-end">
          <Button size="sm" variant="ghost" icon={MoonStar} onClick={() => setOpen(true)}>
            Günü kapat
          </Button>
        </div>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title="Günü kapat" description={summary(tasks)}>
        {open && (
          <CloseForm
            date={date}
            openTasks={openTasks}
            onDone={() => {
              dismiss()
              setOpen(false)
            }}
          />
        )}
      </Modal>
    </>
  )
}

function summary(tasks: Task[]): string {
  const counted = tasks.filter((t) => t.status !== 'cancelled')
  const done = counted.filter((t) => t.status === 'done').length
  const open = counted.length - done
  return `${counted.length} görevden ${done} tanesi tamamlandı, ${open} tanesi açık.`
}

function CloseForm({ date, openTasks, onDone }: { date: string; openTasks: Task[]; onDone: () => void }) {
  const today = todayKey()
  const target = date === today ? toKey(addDays(parseKey(today)!, 1)) : today
  const targetLabel = date === today ? 'yarına' : 'bugüne'
  const [picked, setPicked] = useState<ReadonlySet<number>>(() => new Set(openTasks.map((t) => t.id)))
  const updateWithUndo = useUpdateWithUndo()
  const toggle = (id: number) =>
    setPicked((cur) => {
      const next = new Set(cur)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const move = () => {
    const chosen = openTasks.filter((t) => picked.has(t.id))
    if (chosen.length > 0) {
      updateWithUndo(
        chosen,
        { plan_date: target },
        `${chosen.length} görev ${targetLabel} taşındı (${formatShortDate(parseKey(target)!)})`,
      )
    }
    onDone()
  }

  return (
    <div>
      <p className="mb-2 text-xs font-medium text-zinc-500">
        Açık kalanlardan {targetLabel} taşınacakları seçin:
      </p>
      <ul className="max-h-72 divide-y divide-zinc-100 overflow-y-auto rounded-lg border border-zinc-200">
        {openTasks.map((t) => {
          const on = picked.has(t.id)
          return (
            <li key={t.id}>
              <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 hover:bg-zinc-50">
                <input type="checkbox" checked={on} onChange={() => toggle(t.id)} className="sr-only" />
                <span
                  aria-hidden
                  className={cn(
                    'flex size-4 shrink-0 items-center justify-center rounded border-[1.5px] transition-colors',
                    on ? 'border-zinc-900 bg-zinc-900 text-white' : 'border-zinc-300 text-transparent',
                  )}
                >
                  <Check className="size-2.5" strokeWidth={3.5} />
                </span>
                <span className="min-w-0 flex-1 truncate text-sm text-zinc-900">{t.title}</span>
                <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-zinc-500">
                  <span className={cn('size-1.5 rounded-full', STATUS_DOT[t.status])} />
                  {STATUS_LABEL[t.status]}
                </span>
              </label>
            </li>
          )
        })}
      </ul>
      <div className="mt-6 flex items-center justify-end gap-2">
        <Button variant="ghost" onClick={onDone}>
          Taşımadan kapat
        </Button>
        <Button variant="primary" onClick={move} disabled={picked.size === 0}>
          {picked.size > 0 ? `${picked.size} görevi ${targetLabel} taşı` : 'Görev seçilmedi'}
        </Button>
      </div>
    </div>
  )
}
