import { ArrowDown, ArrowUp, ChevronDown, Copy, Pencil, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Progress } from '@/components/ui/Progress'
import { RowMenu } from '@/components/ui/RowMenu'
import type { RegistroLocal } from '@/database/types'
import { formatarPercentual, type Progresso } from '@/services/progresso'
import { cn } from '@/utils/cn'
import { TopicoItem, type AcoesTopico } from './TopicoItem'

type Disciplina = RegistroLocal<'disciplina'>
type Topico = RegistroLocal<'topico'>

interface Props extends AcoesTopico {
  disciplina: Disciplina
  topicos: Topico[]
  /** Filtro de exibição: decide quais tópicos aparecem (não altera o progresso). */
  mostrar: (topico: Topico) => boolean
  progresso: Progresso
  recolhida: boolean
  aoAlternar: () => void
  primeira: boolean
  ultima: boolean
  aoAdicionarAssuntos: (disciplina: Disciplina) => void
  aoRenomearDisciplina: (disciplina: Disciplina) => void
  aoDuplicarDisciplina: (disciplina: Disciplina) => void
  aoMoverDisciplina: (disciplina: Disciplina, direcao: -1 | 1) => void
  aoExcluirDisciplina: (disciplina: Disciplina) => void
}

export function DisciplinaCard(props: Props) {
  const { disciplina, topicos, mostrar, progresso, recolhida } = props
  const assuntos = topicos.filter((t) => !t.parentId)
  const subsDe = (id: string) => topicos.filter((t) => t.parentId === id)
  const visiveis = assuntos
    .map((a) => {
      const subs = subsDe(a.id).filter(mostrar)
      return { assunto: a, subs, aparece: subs.length > 0 || (subsDe(a.id).length === 0 && mostrar(a)) }
    })
    .filter((v) => v.aparece)
  const idConteudo = `disciplina-${disciplina.id}`

  return (
    <section className="rounded-card border border-lilas-100 bg-white shadow-suave">
      <div className="flex items-center gap-1 p-3 sm:p-4">
        <button
          type="button"
          onClick={props.aoAlternar}
          aria-expanded={!recolhida}
          aria-controls={idConteudo}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-xl px-1 text-left"
        >
          <ChevronDown size={18} aria-hidden className={cn('shrink-0 text-cinza-400 transition-transform', recolhida && '-rotate-90')} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-3">
              <h3 className="truncate font-semibold text-roxo-900">{disciplina.nome}</h3>
              <span className="shrink-0 text-sm font-medium text-roxo-700">{formatarPercentual(progresso.percentual)}</span>
            </div>
            <Progress valor={progresso.percentual} rotulo={`Progresso de ${disciplina.nome}`} className="mt-2" />
            <p className="mt-1 text-xs text-cinza-500">
              {progresso.total ? `${progresso.concluidos} de ${progresso.total} estudados` : 'Sem assuntos'}
            </p>
          </div>
        </button>
        <RowMenu
          rotulo={`Ações da disciplina ${disciplina.nome}`}
          acoes={[
            { rotulo: 'Adicionar assuntos', icone: Plus, aoClicar: () => props.aoAdicionarAssuntos(disciplina) },
            { rotulo: 'Renomear', icone: Pencil, aoClicar: () => props.aoRenomearDisciplina(disciplina) },
            { rotulo: 'Duplicar', icone: Copy, aoClicar: () => props.aoDuplicarDisciplina(disciplina) },
            { rotulo: 'Mover para cima', icone: ArrowUp, desabilitada: props.primeira, aoClicar: () => props.aoMoverDisciplina(disciplina, -1) },
            { rotulo: 'Mover para baixo', icone: ArrowDown, desabilitada: props.ultima, aoClicar: () => props.aoMoverDisciplina(disciplina, 1) },
            { rotulo: 'Excluir', icone: Trash2, perigo: true, aoClicar: () => props.aoExcluirDisciplina(disciplina) },
          ]}
        />
      </div>

      {!recolhida && (
        <div id={idConteudo} className="border-t border-lilas-100 px-2 pb-3 pt-1 sm:px-3">
          {visiveis.length > 0 ? (
            <ul>
              {visiveis.map(({ assunto, subs }) => (
                <TopicoItem key={assunto.id} {...props} topico={assunto} todos={topicos} irmaos={assuntos} subsVisiveis={subs} />
              ))}
            </ul>
          ) : (
            <p className="px-2 py-4 text-sm text-cinza-500">
              {assuntos.length ? 'Nenhum assunto com esse filtro.' : 'Nenhum assunto cadastrado nesta disciplina.'}
            </p>
          )}
          <Button variante="fantasma" className="mt-1 text-roxo-600" onClick={() => props.aoAdicionarAssuntos(disciplina)}>
            <Plus size={16} aria-hidden /> Adicionar assuntos
          </Button>
        </div>
      )}
    </section>
  )
}
