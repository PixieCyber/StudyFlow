import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

export function EmptyState({ icone: Icone, titulo, texto, acao }: { icone: LucideIcon; titulo: string; texto: string; acao?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-card border border-dashed border-lilas-200 bg-white/60 px-6 py-10 text-center">
      <span className="mb-3 grid size-12 place-items-center rounded-2xl bg-lilas-100 text-roxo-600">
        <Icone size={22} aria-hidden />
      </span>
      <p className="font-medium text-roxo-900">{titulo}</p>
      <p className="mt-1 max-w-sm text-sm text-cinza-500">{texto}</p>
      {acao && <div className="mt-4">{acao}</div>}
    </div>
  )
}
