import { MoreVertical, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { cn } from '@/utils/cn'

export interface AcaoMenu {
  rotulo: string
  icone?: LucideIcon
  aoClicar: () => void
  perigo?: boolean
  desabilitada?: boolean
}

/** Botão "⋮" com a lista de ações de um item. Fecha com Esc ou clique fora. */
export function RowMenu({ acoes, rotulo }: { acoes: AcaoMenu[]; rotulo: string }) {
  const [aberto, setAberto] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!aberto) return
    const fora = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setAberto(false)
    }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setAberto(false)
    document.addEventListener('pointerdown', fora)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', fora)
      document.removeEventListener('keydown', esc)
    }
  }, [aberto])

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        aria-label={rotulo}
        aria-haspopup="menu"
        aria-expanded={aberto}
        onClick={() => setAberto((v) => !v)}
        className="grid size-10 place-items-center rounded-xl text-cinza-500 hover:bg-lilas-50 hover:text-roxo-700"
      >
        <MoreVertical size={18} />
      </button>
      {aberto && (
        <ul
          role="menu"
          className="animate-entrada absolute right-0 z-30 mt-1 min-w-52 rounded-2xl border border-lilas-100 bg-white p-1 shadow-suave"
        >
          {acoes.map(({ rotulo: r, icone: Icone, aoClicar, perigo, desabilitada }) => (
            <li key={r}>
              <button
                type="button"
                role="menuitem"
                disabled={desabilitada}
                onClick={() => {
                  setAberto(false)
                  aoClicar()
                }}
                className={cn(
                  'flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm disabled:opacity-40',
                  perigo ? 'text-rosa-400 hover:bg-rosa-50' : 'text-roxo-900 hover:bg-lilas-50',
                )}
              >
                {Icone && <Icone size={16} aria-hidden />}
                {r}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
