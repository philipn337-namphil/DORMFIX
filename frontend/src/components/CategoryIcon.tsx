import { AirVent, Armchair, Droplets, Flame, Wifi, Wrench, Zap, type LucideIcon } from 'lucide-react'
import { useCategories } from '@/api/catalog'
import { cn } from '@/lib/cn'

const BY_CODE: [RegExp, LucideIcon][] = [
  [/ELEC|LIGHT/, Zap], [/PLUMB|WATER/, Droplets], [/HVAC|AIR|HEAT/, AirVent],
  [/FURN|DOOR/, Armchair], [/SAFE|FIRE/, Flame], [/NET|WIFI/, Wifi],
]

export function iconForCategory(code?: string): LucideIcon {
  return BY_CODE.find(([re]) => code && re.test(code))?.[1] ?? Wrench
}

export function CategoryIcon({ categoryId, className, tone = 'brand' }: { categoryId: number; className?: string; tone?: 'brand' | 'white' }) {
  const { byId } = useCategories()
  const Icon = iconForCategory(byId.get(categoryId)?.code)
  return (
    <span className={cn('grid shrink-0 place-items-center rounded-2xl',
      tone === 'brand' ? 'bg-brand-50 text-brand-500' : 'bg-white/20 text-white', className ?? 'size-11')}>
      <Icon className="size-5" />
    </span>
  )
}

export function useCategoryName(categoryId: number | undefined) {
  const { byId } = useCategories()
  return categoryId ? byId.get(categoryId)?.name ?? '' : ''
}
