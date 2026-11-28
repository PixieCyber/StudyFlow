import { cn } from '@/utils/cn'

interface Props {
  /** 0 a 100 */
  valor: number
  rotulo: string
  className?: string
}

export function Progress({ valor, rotulo, className }: Props) {
  const v = Math.max(0, Math.min(100, valor))
  return (
    <div
      role="progressbar"
      aria-label={rotulo}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(v)}
      className={cn('h-2 w-full overflow-hidden rounded-full bg-lilas-100', className)}
    >
      <div
        className="h-full rounded-full bg-gradient-to-r from-rosa-300 to-roxo-500 transition-all duration-500"
        style={{ width: `${v}%` }}
      />
    </div>
  )
}
