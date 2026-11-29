import type { ButtonHTMLAttributes } from 'react'
import { cn } from '@/lib/cn'

type Variant = 'primary' | 'secondary' | 'soft' | 'ghost' | 'danger'
type Size = 'sm' | 'md' | 'lg'

const variants: Record<Variant, string> = {
  primary: 'bg-brand-500 text-white hover:bg-brand-600',
  secondary: 'bg-white text-ink border border-line hover:bg-slate-50',
  soft: 'bg-brand-50 text-brand-600 hover:bg-brand-100',
  ghost: 'text-ink-2 hover:bg-slate-100',
  danger: 'bg-red-50 text-red-600 hover:bg-red-100',
}
const sizes: Record<Size, string> = {
  sm: 'h-8 px-3 text-[13px] rounded-lg',
  md: 'h-10 px-4 text-sm rounded-xl',
  lg: 'h-13 px-5 text-base rounded-2xl',
}

export function Button({ className, variant = 'primary', size = 'md', ...props }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }) {
  return (
    <button
      className={cn(
        'inline-flex items-center justify-center gap-2 font-semibold transition-colors active:scale-[0.98]',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2',
        'disabled:pointer-events-none disabled:opacity-40',
        variants[variant], sizes[size], className,
      )}
      {...props}
    />
  )
}
