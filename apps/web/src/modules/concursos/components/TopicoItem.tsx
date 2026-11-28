import { ArrowDown, ArrowUp, Copy, ListPlus, Pencil, Trash2 } from 'lucide-react'
import { RowMenu, type AcaoMenu } from '@/components/ui/RowMenu'
import type { RegistroLocal } from '@/database/types'
import { progressoTopico, statusDerivado, type StatusTopico } from '@/services/progresso'
import { cn } from '@/utils/cn'
import { CheckboxStatus, SeletorStatus } from './StatusControl'

type Topico = RegistroLocal<'topico'>

export interface AcoesTopico {
  aoMudarStatus: (topico: Topico, status: StatusTopico) => void
  aoAdicionarSubs: (topico: Topico) => void
  aoRenomear: (topico: Topico) => void
  aoDuplicar: (topico: Topico) => void
  aoMover: (topico: Topico, irmaos: Topico[], direcao: -1 | 1) => void
  aoExcluir: (topico: Topico) => void
}

interface Props extends AcoesTopico {
  topico: Topico
  /** Todos os tópicos da disciplina (para derivar status e progresso). */
  todos: Topico[]
  irmaos: Topico[]
  /** Subassuntos a mostrar (já filtrados). */
  subsVisiveis: Topico[]
  ehSub?: boolean
}

export function TopicoItem(props: Props) {
  const { topico, todos, irmaos, subsVisiveis, ehSub = false } = props
  const subsTodos = todos.filter((t) => t.parentId === topico.id).sort((a, b) => a.ordem - b.ordem)
  const temSubs = subsTodos.length > 0
  const status = statusDerivado(topico, todos)
  const p = progressoTopico(topico, todos)
  const i = irmaos.findIndex((t) => t.id === topico.id)

  const acoes: AcaoMenu[] = [
    ...(!ehSub ? [{ rotulo: 'Adicionar subassuntos', icone: ListPlus, aoClicar: () => props.aoAdicionarSubs(topico) }] : []),
    { rotulo: 'Renomear', icone: Pencil, aoClicar: () => props.aoRenomear(topico) },
    { rotulo: 'Duplicar', icone: Copy, aoClicar: () => props.aoDuplicar(topico) },
    { rotulo: 'Mover para cima', icone: ArrowUp, desabilitada: i <= 0, aoClicar: () => props.aoMover(topico, irmaos, -1) },
    { rotulo: 'Mover para baixo', icone: ArrowDown, desabilitada: i === irmaos.length - 1, aoClicar: () => props.aoMover(topico, irmaos, 1) },
    { rotulo: 'Excluir', icone: Trash2, perigo: true, aoClicar: () => props.aoExcluir(topico) },
  ]

  return (
    <li className={cn(ehSub && 'ml-6 border-l-2 border-lilas-100 pl-2 sm:ml-9')}>
      <div className="flex items-start gap-1 rounded-xl py-0.5 hover:bg-lilas-50/60">
        <CheckboxStatus nome={topico.nome} status={status} aoMudar={(s) => props.aoMudarStatus(topico, s)} />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5 py-2.5 sm:flex-row sm:items-center sm:gap-3">
          <span className={cn('min-w-0 flex-1 text-sm text-roxo-900', !ehSub && temSubs && 'font-medium')}>
            {topico.nome}
          </span>
          <div className="flex items-center gap-2">
            {temSubs && (
              <span className="text-xs text-cinza-500" title="Subassuntos estudados">
                {p.concluidos}/{p.total}
              </span>
            )}
            <SeletorStatus nome={topico.nome} status={status} aoMudar={(s) => props.aoMudarStatus(topico, s)} />
          </div>
        </div>
        <RowMenu rotulo={`Ações de ${topico.nome}`} acoes={acoes} />
      </div>
      {subsVisiveis.length > 0 && (
        <ul>
          {subsVisiveis.map((sub) => (
            <TopicoItem key={sub.id} {...props} topico={sub} irmaos={subsTodos} subsVisiveis={[]} ehSub />
          ))}
        </ul>
      )}
    </li>
  )
}
