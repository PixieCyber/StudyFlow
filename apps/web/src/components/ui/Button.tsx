import type { ButtonHTMLAttributes } from 'react'
import { cn } from '@/utils/cn'

type Variante = 'primario' | 'suave' | 'fantasma'

const estilos: Record<Variante, string> = {
  primario: 'bg-roxo-600 text-white hover:bg-roxo-700 shadow-suave',
  suave: 'bg-lilas-100 text-roxo-700 hover:bg-lilas-200',
  fantasma: 'text-cinza-600 hover:bg-lilas-100',
}

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: Variante
}

export function Button({ variante = 'primario', className, type = 'button', ...rest }: Props) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-medium transition-colors',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-roxo-500 disabled:opacity-50',
        estilos[variante],
        className,
      )}
      {...rest}
    />
  )
}
