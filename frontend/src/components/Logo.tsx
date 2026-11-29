export function LogoMark({ className = 'size-8' }: { className?: string }) {
  return (
    <span className={`grid place-items-center rounded-[10px] bg-brand-500 text-white ${className}`}>
      <svg viewBox="0 0 24 24" className="size-[60%]" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
        <path d="M7 5h5a7 7 0 0 1 0 14H7z" /><path d="M3 12h6" />
      </svg>
    </span>
  )
}

export function Logo({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 text-xl font-extrabold tracking-tight ${className}`}>
      <LogoMark />
      DormFix<span className="-ml-1.5 text-brand-500">.</span>
    </span>
  )
}
