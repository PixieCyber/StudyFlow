import { ArrowDown, ArrowUp, ChevronDown, Copy, ListPlus, Pencil, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Progress } from '@/components/ui/Progress'
import { RowMenu } from '@/components/ui/RowMenu'
import type { RegistroLocal } from '@/database/types'
import { formatarPercentual } from '@/services/progresso'
import { formatarHoras, progressoAulas, type ProgressoAulas } from '@/services/progressoCronograma'
import { cn } from '@/utils/cn'
import { dataCurta } from '@/utils/datas'
import { AulaItem } from './AulaItem'

type Modulo = RegistroLocal<'modulo'>
type Md = RegistroLocal<'moduloDisciplina'>
type Aula = RegistroLocal<'aula'>

export interface AcoesModulo {
  aoEditarModulo: (m: Modulo) => void
  aoDuplicarModulo: (m: Modulo) => void
  aoMoverModulo: (m: Modulo, d: -1 | 1) => void
  aoExcluirModulo: (m: Modulo) => void
  aoAdicionarDisciplina: (m: Modulo) => void
  aoAdicionarAulas: (md: Md) => void
  aoRenomearMd: (md: Md) => void
  aoMoverMd: (md: Md, irmas: Md[], d: -1 | 1) => void
  aoExcluirMd: (md: Md) => void
  aoEditarAula: (a: Aula) => void
  aoMoverAula: (a: Aula, irmas: Aula[], d: -1 | 1) => void
  aoExcluirAula: (a: Aula) => void
}

function periodo(m: Modulo) {
  if (m.periodoInicio && m.periodoFim) return `${dataCurta(m.periodoInicio)} a ${dataCurta(m.periodoFim)}`
  if (m.periodoInicio) return `a partir de ${dataCurta(m.periodoInicio)}`
  if (m.periodoFim) return `até ${dataCurta(m.periodoFim)}`
  return null
}

export function ModuloSecao({ modulo, mds, aulas, progresso, primeiro, ultimo, recolhido, aoAlternar, ...acoes }: AcoesModulo & {
  modulo: Modulo
  mds: Md[]
  aulas: Aula[]
  progresso: ProgressoAulas
  primeiro: boolean
  ultimo: boolean
  recolhido: boolean
  aoAlternar: () => void
}) {
  const detalhes = [
    periodo(modulo),
    modulo.cargaHorariaHoras !== undefined && `carga ${formatarHoras(Math.round(modulo.cargaHorariaHoras * 60))}`,
    progresso.minutosPrevistos > 0 && `${formatarHoras(progresso.minutosConcluidos)} de ${formatarHoras(progresso.minutosPrevistos)} em aulas`,
  ].filter(Boolean)

  return (
    <section id={`modulo-${modulo.id}`} className="scroll-mt-4 rounded-card border border-lilas-100 bg-white shadow-suave">
      <div className="flex items-center gap-1 p-3 sm:p-4">
        <button type="button" onClick={aoAlternar} aria-expanded={!recolhido} className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-xl px-1 text-left">
          <ChevronDown size={18} aria-hidden className={cn('shrink-0 text-cinza-400 transition-transform', recolhido && '-rotate-90')} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-3">
              <h3 className="truncate font-semibold text-roxo-900">{modulo.nome}</h3>
              <span className="shrink-0 text-sm font-medium text-roxo-700">{formatarPercentual(progresso.percentual)}</span>
            </div>
            <Progress valor={progresso.percentual} rotulo={`Progresso do módulo ${modulo.nome}`} className="mt-2" />
            <p className="mt-1 text-xs text-cinza-500">
              {progresso.total ? `${progresso.concluidos} de ${progresso.total} aulas` : 'Sem aulas'}
              {detalhes.length > 0 && ` · ${detalhes.join(' · ')}`}
            </p>
          </div>
        </button>
        <RowMenu
          rotulo={`Ações do módulo ${modulo.nome}`}
          acoes={[
            { rotulo: 'Adicionar disciplina', icone: Plus, aoClicar: () => acoes.aoAdicionarDisciplina(modulo) },
            { rotulo: 'Editar módulo', icone: Pencil, aoClicar: () => acoes.aoEditarModulo(modulo) },
            { rotulo: 'Duplicar', icone: Copy, aoClicar: () => acoes.aoDuplicarModulo(modulo) },
            { rotulo: 'Mover para cima', icone: ArrowUp, desabilitada: primeiro, aoClicar: () => acoes.aoMoverModulo(modulo, -1) },
            { rotulo: 'Mover para baixo', icone: ArrowDown, desabilitada: ultimo, aoClicar: () => acoes.aoMoverModulo(modulo, 1) },
            { rotulo: 'Excluir', icone: Trash2, perigo: true, aoClicar: () => acoes.aoExcluirModulo(modulo) },
          ]}
        />
      </div>

      {!recolhido && (
        <div className="border-t border-lilas-100 px-2 pb-3 pt-2 sm:px-4">
          {(modulo.meta || modulo.observacoes) && (
            <div className="mb-3 rounded-2xl bg-lilas-50 px-3 py-2 text-sm text-cinza-600">
              {modulo.meta && <p><span className="font-medium text-roxo-900">Meta:</span> {modulo.meta}</p>}
              {modulo.observacoes && <p className="whitespace-pre-line">{modulo.observacoes}</p>}
            </div>
          )}
          {mds.length === 0 && <p className="px-2 py-3 text-sm text-cinza-500">Adicione as disciplinas deste módulo e depois as aulas.</p>}
          <div className="flex flex-col gap-4">
            {mds.map((md, i) => {
              const daMd = aulas.filter((a) => a.moduloDisciplinaId === md.id)
              const p = progressoAulas(daMd)
              return (
                <div key={md.id}>
                  <div className="flex items-center gap-2 px-2">
                    <h4 className="min-w-0 flex-1 truncate text-sm font-semibold text-roxo-700">{md.nome}</h4>
                    <span className="text-xs text-cinza-500">{p.concluidos}/{p.total}</span>
                    <RowMenu
                      rotulo={`Ações da disciplina ${md.nome} no módulo`}
                      acoes={[
                        { rotulo: 'Adicionar aulas', icone: ListPlus, aoClicar: () => acoes.aoAdicionarAulas(md) },
                        { rotulo: 'Renomear', icone: Pencil, aoClicar: () => acoes.aoRenomearMd(md) },
                        { rotulo: 'Mover para cima', icone: ArrowUp, desabilitada: i === 0, aoClicar: () => acoes.aoMoverMd(md, mds, -1) },
                        { rotulo: 'Mover para baixo', icone: ArrowDown, desabilitada: i === mds.length - 1, aoClicar: () => acoes.aoMoverMd(md, mds, 1) },
                        { rotulo: 'Excluir', icone: Trash2, perigo: true, aoClicar: () => acoes.aoExcluirMd(md) },
                      ]}
                    />
                  </div>
                  <ul>
                    {daMd.map((a, j) => (
                      <AulaItem
                        key={a.id}
                        aula={a}
                        primeira={j === 0}
                        ultima={j === daMd.length - 1}
                        aoEditar={() => acoes.aoEditarAula(a)}
                        aoMover={(d) => acoes.aoMoverAula(a, daMd, d)}
                        aoExcluir={() => acoes.aoExcluirAula(a)}
                      />
                    ))}
                  </ul>
                  <Button variante="fantasma" className="min-h-9 text-roxo-600" onClick={() => acoes.aoAdicionarAulas(md)}>
                    <Plus size={16} aria-hidden /> Adicionar aulas
                  </Button>
                </div>
              )
            })}
          </div>
          <Button variante="suave" className="mt-3" onClick={() => acoes.aoAdicionarDisciplina(modulo)}>
            <Plus size={16} aria-hidden /> Disciplina no módulo
          </Button>
        </div>
      )}
    </section>
  )
}
