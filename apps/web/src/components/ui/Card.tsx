import type { HTMLAttributes } from 'react'
import { cn } from '@/utils/cn'

export function Card({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('rounded-card border border-lilas-100 bg-white p-5 shadow-suave', className)}
      {...rest}
    />
  )
}
