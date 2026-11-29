import { AlertCircle } from 'lucide-react'
import type { ReactNode } from 'react'

export function ErrorAlert({ children, traceId }: { children: ReactNode; traceId?: string }) {
  return (
    <div role="alert" className="flex gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">
      <AlertCircle className="mt-0.5 size-4 shrink-0" />
      <div>
        <p>{children}</p>
        {traceId && <p className="mt-0.5 text-xs text-red-500/80">추적 ID: {traceId}</p>}
      </div>
    </div>
  )
}
