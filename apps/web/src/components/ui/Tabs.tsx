import { cn } from '@/utils/cn'

interface Props<T extends string> {
  rotulo: string
  abas: Array<{ valor: T; rotulo: string }>
  valor: T
  aoMudar: (valor: T) => void
  className?: string
}

/** Abas em formato "pílula". Em telas estreitas a faixa rola na horizontal em vez de quebrar. */
export function Tabs<T extends string>({ rotulo, abas, valor, aoMudar, className }: Props<T>) {
  return (
    <div className={cn('-mx-1 overflow-x-auto px-1', className)}>
      <div role="tablist" aria-label={rotulo} className="inline-flex rounded-xl bg-lilas-100 p-1">
        {abas.map((a) => (
          <button
            key={a.valor}
            type="button"
            role="tab"
            aria-selected={valor === a.valor}
            onClick={() => aoMudar(a.valor)}
            className={cn(
              'min-h-9 whitespace-nowrap rounded-lg px-3 text-sm font-medium',
              valor === a.valor ? 'bg-white text-roxo-700 shadow-suave' : 'text-cinza-600',
            )}
          >
            {a.rotulo}
          </button>
        ))}
      </div>
    </div>
  )
}
