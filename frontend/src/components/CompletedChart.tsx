import { useState } from 'react'
import { formatShortDate, parseKey } from '../lib/dates'

type Point = { date: string; count: number }

/** Round top for the y-axis whose half is a whole number too: 1–4, then 6, 8, 10, 20, 40, 50, 100, … */
function niceMax(max: number): number {
  if (max <= 4) return Math.max(max, 1)
  if (max <= 10) return Math.ceil(max / 2) * 2
  const pow = 10 ** Math.floor(Math.log10(max))
  for (const m of [2, 4, 5, 10]) if (m * pow >= max) return m * pow
  return 10 * pow
}

/** Single-series column chart: tasks completed per day. Hover or focus a day for its value. */
export default function CompletedChart({ data }: { data: Point[] }) {
  const [active, setActive] = useState<number | null>(null)
  const top = niceMax(Math.max(0, ...data.map((d) => d.count)))
  const ticks = top <= 4 ? Array.from({ length: top + 1 }, (_, i) => i) : [0, top / 2, top]
  const H = 160

  return (
    <figure>
      <div className="flex gap-2">
        {/* y-axis labels */}
        <div className="relative w-6 shrink-0 text-right text-[11px] text-slate-400" style={{ height: H }}>
          {ticks.map((t) => (
            <span key={t} className="absolute right-0 -translate-y-1/2" style={{ top: H - (t / top) * H }}>
              {t}
            </span>
          ))}
        </div>

        <div className="relative min-w-0 flex-1">
          {/* recessive gridlines */}
          {ticks.map((t) => (
            <div
              key={t}
              className={`absolute inset-x-0 border-t ${t === 0 ? 'border-slate-300' : 'border-dashed border-slate-100'}`}
              style={{ top: H - (t / top) * H }}
            />
          ))}

          <div className="relative flex items-end gap-[2px]" style={{ height: H }} onMouseLeave={() => setActive(null)}>
            {data.map((d, i) => {
              const h = (d.count / top) * H
              const date = parseKey(d.date)!
              return (
                <div
                  key={d.date}
                  tabIndex={0}
                  onMouseEnter={() => setActive(i)}
                  onFocus={() => setActive(i)}
                  onBlur={() => setActive(null)}
                  className="group relative flex h-full flex-1 items-end outline-none"
                  aria-label={`${formatShortDate(date)}: ${d.count} görev tamamlandı`}
                >
                  {/* full-height hit target; the bar sits on the baseline */}
                  <div
                    className={`w-full rounded-t-[4px] transition-colors ${
                      active === i ? 'bg-indigo-700' : 'bg-indigo-500'
                    } group-focus-visible:ring-2 group-focus-visible:ring-indigo-300`}
                    style={{ height: d.count ? Math.max(h, 3) : 0 }}
                  />
                  {active === i && (
                    <div
                      className="pointer-events-none absolute z-10 -translate-x-1/2 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs whitespace-nowrap text-white shadow-lg"
                      style={{ left: '50%', bottom: Math.max(h, 0) + 8 }}
                    >
                      <div className="text-slate-300">{formatShortDate(date)}</div>
                      <div className="font-semibold">{d.count} tamamlandı</div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>

          {/* x-axis: a label about once a week, always the last day */}
          <div className="relative mt-1.5 h-4 text-[11px] text-slate-400">
            {data.map((d, i) =>
              i % 7 === (data.length - 1) % 7 ? (
                <span
                  key={d.date}
                  // the last label is right-aligned so it does not overflow the plot
                  className={`absolute whitespace-nowrap ${i === data.length - 1 ? '-translate-x-full' : '-translate-x-1/2'}`}
                  style={{ left: i === data.length - 1 ? '100%' : `${((i + 0.5) / data.length) * 100}%` }}
                >
                  {formatShortDate(parseKey(d.date)!).split(' ').slice(0, 2).join(' ')}
                </span>
              ) : null,
            )}
          </div>
        </div>
      </div>

      {/* table view for screen readers */}
      <table className="sr-only">
        <caption>Günlere göre tamamlanan görevler</caption>
        <thead>
          <tr>
            <th>Gün</th>
            <th>Tamamlanan</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.date}>
              <td>{formatShortDate(parseKey(d.date)!)}</td>
              <td>{d.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}
