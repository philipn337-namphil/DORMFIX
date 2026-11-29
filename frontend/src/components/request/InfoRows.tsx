import type { ReactNode } from 'react'

export function InfoRows({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="space-y-2.5 text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="flex gap-4">
          <dt className="w-20 shrink-0 text-ink-3">{k}</dt>
          <dd className="min-w-0 flex-1 font-medium">{v}</dd>
        </div>
      ))}
    </dl>
  )
}
