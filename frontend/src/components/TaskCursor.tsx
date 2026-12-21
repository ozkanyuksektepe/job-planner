import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { isTypingTarget } from '../lib/palette'

// A keyboard cursor over the task rows of a page: J/K move it, and the row it is on answers
// the task keys itself (see TaskItem). Rows mark themselves with data-task-row="<id>".

type Cursor = { active: number | null; setActive: (id: number | null) => void }

const CursorContext = createContext<Cursor | null>(null)

export const useTaskCursor = () => useContext(CursorContext)

const rowIds = () =>
  [...document.querySelectorAll<HTMLElement>('[data-task-row]')].map((el) => Number(el.dataset.taskRow))

export function TaskCursorProvider({ children }: { children: ReactNode }) {
  const [active, setActive] = useState<number | null>(null)
  const lastIndex = useRef(-1)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target)) return
      const key = e.key.toLowerCase()
      if (key === 'escape') {
        setActive(null)
        return
      }
      if (key !== 'j' && key !== 'k') return
      const ids = rowIds()
      if (ids.length === 0) return
      e.preventDefault()
      const at = active != null ? ids.indexOf(active) : -1
      // The row may have just left the list (done, moved, deleted): continue from where it was.
      const from = at >= 0 ? at : key === 'j' ? lastIndex.current - 1 : lastIndex.current
      const next = Math.max(0, Math.min(ids.length - 1, key === 'j' ? from + 1 : from - 1))
      lastIndex.current = next
      setActive(ids[next])
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [active])

  const set = (id: number | null) => {
    if (id != null) lastIndex.current = rowIds().indexOf(id)
    setActive(id)
  }

  return <CursorContext.Provider value={{ active, setActive: set }}>{children}</CursorContext.Provider>
}

/**
 * Opened with ?gorev=<id> (from the command palette or a link): once that task's row is on the
 * page, open it, put the cursor on it and bring it into view; then drop the parameter.
 */
export function useOpenTaskFromUrl(open: (id: number) => void) {
  const [params, setParams] = useSearchParams()
  const cursor = useTaskCursor()
  const id = Number(params.get('gorev'))
  useEffect(() => {
    if (!id) return
    let tries = 0
    let frame = 0
    const look = () => {
      const row = document.querySelector(`[data-task-row="${id}"]`)
      if (row) {
        open(id)
        cursor?.setActive(id)
        setTimeout(() => row.scrollIntoView({ block: 'center', behavior: 'smooth' }), 50)
      }
      if (row || ++tries > 120) {
        setParams(
          (p) => {
            p.delete('gorev')
            return p
          },
          { replace: true },
        )
        return
      }
      frame = requestAnimationFrame(look)
    }
    look()
    return () => cancelAnimationFrame(frame)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])
}

/** useOpenTaskFromUrl as an element, for pages that render the provider themselves. */
export function OpenTaskFromUrl({ open }: { open: (id: number) => void }) {
  useOpenTaskFromUrl(open)
  return null
}
