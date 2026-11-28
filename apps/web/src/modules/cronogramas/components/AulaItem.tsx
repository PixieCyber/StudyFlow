import { ArrowDown, ArrowUp, CalendarDays, Clock, ExternalLink, Pencil, Trash2 } from 'lucide-react'
import { Check } from 'lucide-react'
import { RowMenu } from '@/components/ui/RowMenu'
import type { RegistroLocal } from '@/database/types'
import { repositorios } from '@/repositories'
import { cn } from '@/utils/cn'
import { dataCurta } from '@/utils/datas'

type Aula = RegistroLocal<'aula'>

export function CheckAula({ aula }: { aula: Aula }) {
  const feita = aula.status === 'concluida'
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={feita}
      aria-label={`${feita ? 'Desmarcar' : 'Marcar'} aula "${aula.titulo}" como concluída`}
      onClick={() => void repositorios.aula.atualizar(aula.id, { status: feita ? 'nao_iniciada' : 'concluida' })}
      className="grid size-11 shrink-0 place-items-center rounded-xl hover:bg-lilas-50"
    >
      <span className={cn('grid size-6 place-items-center rounded-lg border-2', feita ? 'border-roxo-500 bg-roxo-500 text-white' : 'border-lilas-300 bg-white')}>
        {feita && <Check size={16} strokeWidth={3} aria-hidden />}
      </span>
    </button>
  )
}

export function MetaAula({ aula }: { aula: Aula }) {
  const partes = [
    aula.dataPrevista && (
      <span key="d" className="inline-flex items-center gap-1"><CalendarDays size={12} aria-hidden />{dataCurta(aula.dataPrevista)}</span>
    ),
    aula.duracaoMinutos !== undefined && (
      <span key="t" className="inline-flex items-center gap-1"><Clock size={12} aria-hidden />{aula.duracaoMinutos} min</span>
    ),
    aula.status === 'em_andamento' && <span key="s" className="rounded-full bg-lilas-100 px-2 text-roxo-700">Em andamento</span>,
  ].filter(Boolean)
  if (!partes.length) return null
  return <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-cinza-500">{partes}</div>
}

export function AulaItem({ aula, primeira, ultima, aoEditar, aoMover, aoExcluir }: {
  aula: Aula
  primeira: boolean
  ultima: boolean
  aoEditar: () => void
  aoMover: (direcao: -1 | 1) => void
  aoExcluir: () => void
}) {
  return (
    <li className="flex items-start gap-1 rounded-xl hover:bg-lilas-50/60">
      <CheckAula aula={aula} />
      <div className="min-w-0 flex-1 py-2.5">
        <button type="button" onClick={aoEditar} className={cn('text-left text-sm text-roxo-900 hover:text-roxo-600 hover:underline', aula.status === 'concluida' && 'text-cinza-500')}>
          {aula.titulo}
        </button>
        <MetaAula aula={aula} />
      </div>
      {aula.link && (
        <a href={aula.link} target="_blank" rel="noopener noreferrer" aria-label={`Abrir link da aula ${aula.titulo}`} className="grid size-10 shrink-0 place-items-center rounded-xl text-roxo-600 hover:bg-lilas-50">
          <ExternalLink size={16} />
        </a>
      )}
      <RowMenu
        rotulo={`Ações da aula ${aula.titulo}`}
        acoes={[
          { rotulo: 'Editar', icone: Pencil, aoClicar: aoEditar },
          { rotulo: 'Mover para cima', icone: ArrowUp, desabilitada: primeira, aoClicar: () => aoMover(-1) },
          { rotulo: 'Mover para baixo', icone: ArrowDown, desabilitada: ultima, aoClicar: () => aoMover(1) },
          { rotulo: 'Excluir', icone: Trash2, perigo: true, aoClicar: aoExcluir },
        ]}
      />
    </li>
  )
}
