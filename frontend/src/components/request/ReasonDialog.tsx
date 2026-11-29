import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/field'

export function ReasonDialog({ open, onClose, title, description, required, confirmLabel, danger, pending, onConfirm }: {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  required?: boolean
  confirmLabel: string
  danger?: boolean
  pending?: boolean
  onConfirm: (reason: string | undefined) => void
}) {
  const [reason, setReason] = useState('')
  useEffect(() => { if (open) setReason('') }, [open])
  const invalid = required && !reason.trim()
  return (
    <Dialog open={open} onClose={onClose} title={title}>
      {description && <p className="mb-3 text-sm text-ink-2">{description}</p>}
      <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500}
        placeholder={required ? '사유를 입력해 주세요 (필수)' : '사유 (선택)'} autoFocus />
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button variant="secondary" size="lg" onClick={onClose}>취소</Button>
        <Button size="lg" variant={danger ? 'danger' : 'primary'} disabled={invalid || pending}
          onClick={() => onConfirm(reason.trim() || undefined)}>
          {confirmLabel}
        </Button>
      </div>
    </Dialog>
  )
}
