import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { RegistroLocal } from '@/database/types'
import { repositorios } from '@/repositories'
import type { StatusAula } from '@/services/progressoCronograma'
import { ordemStatusAula, rotuloStatusAula } from '../rotulos'
import { MetaAula } from './AulaItem'

type Aula = RegistroLocal<'aula'>

/** Quadro de tarefas por situação. Os botões ‹ › movem a aula entre as colunas (funciona no toque e no teclado). */
export function VisaoQuadro({ aulas, contexto, aoEditar }: { aulas: Aula[]; contexto: (a: Aula) => string; aoEditar: (a: Aula) => void }) {
  const mover = (a: Aula, para: StatusAula) => void repositorios.aula.atualizar(a.id, { status: para })
  return (
    <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0">
      {ordemStatusAula.map((status, col) => {
        const itens = aulas.filter((a) => a.status === status)
        return (
          <section key={status} aria-label={rotuloStatusAula[status]} className="w-[85%] shrink-0 snap-start rounded-card bg-lilas-100/60 p-3 md:w-auto">
            <h3 className="mb-3 flex items-center justify-between px-1 text-sm font-semibold text-roxo-900">
              {rotuloStatusAula[status]}
              <span className="rounded-full bg-white px-2 text-xs font-medium text-cinza-600">{itens.length}</span>
            </h3>
            <ul className="flex flex-col gap-2">
              {itens.map((a) => (
                <li key={a.id} className="rounded-2xl border border-lilas-100 bg-white p-3 shadow-suave">
                  <button type="button" onClick={() => aoEditar(a)} className="text-left text-sm font-medium text-roxo-900 hover:underline">{a.titulo}</button>
                  <p className="mt-0.5 text-xs text-cinza-500">{contexto(a)}</p>
                  <MetaAula aula={a} />
                  <div className="mt-2 flex justify-between">
                    <button type="button" disabled={col === 0} onClick={() => mover(a, ordemStatusAula[col - 1])} aria-label={`Mover "${a.titulo}" para ${col > 0 ? rotuloStatusAula[ordemStatusAula[col - 1]] : ''}`} className="grid size-9 place-items-center rounded-lg text-cinza-500 hover:bg-lilas-50 disabled:invisible">
                      <ChevronLeft size={18} />
                    </button>
                    <button type="button" disabled={col === 2} onClick={() => mover(a, ordemStatusAula[col + 1])} aria-label={`Mover "${a.titulo}" para ${col < 2 ? rotuloStatusAula[ordemStatusAula[col + 1]] : ''}`} className="grid size-9 place-items-center rounded-lg text-cinza-500 hover:bg-lilas-50 disabled:invisible">
                      <ChevronRight size={18} />
                    </button>
                  </div>
                </li>
              ))}
              {!itens.length && <li className="px-1 py-4 text-center text-xs text-cinza-500">Nenhuma aula</li>}
            </ul>
          </section>
        )
      })}
    </div>
  )
}
