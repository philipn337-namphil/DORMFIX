import { forwardRef, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { cn } from '@/lib/cn'

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...props }, ref) => (
    <textarea ref={ref}
      className={cn('min-h-24 w-full resize-none rounded-xl border border-line bg-white px-3.5 py-3 text-sm placeholder:text-ink-3',
        'focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20', className)}
      {...props} />
  ),
)
Textarea.displayName = 'Textarea'

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, ...props }, ref) => (
    <select ref={ref}
      className={cn('h-10 w-full appearance-none rounded-lg border border-line bg-white bg-no-repeat pl-3 pr-9 text-sm',
        "bg-[url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' fill='none' stroke='%238b95a1' stroke-width='2' viewBox='0 0 24 24'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")] bg-[right_0.6rem_center]",
        'focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20', className)}
      {...props} />
  ),
)
Select.displayName = 'Select'
