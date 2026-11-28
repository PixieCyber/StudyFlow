import type { ReactNode } from 'react'
import { cn } from '@/utils/cn'

export type TomBadge = 'lilas' | 'rosa' | 'roxo' | 'cinza' | 'verde'

const tons: Record<TomBadge, string> = {
  lilas: 'bg-lilas-100 text-roxo-700',
  rosa: 'bg-rosa-100 text-roxo-900',
  roxo: 'bg-roxo-600 text-white',
  cinza: 'bg-lilas-50 text-cinza-600 border border-lilas-100',
  verde: 'bg-emerald-50 text-emerald-700',
}

export function Badge({ tom = 'lilas', children, className }: { tom?: TomBadge; children: ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium', tons[tom], className)}>
      {children}
    </span>
  )
}
