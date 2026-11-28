import { addMonths, eachDayOfInterval, endOfMonth, endOfWeek, format, isSameMonth, startOfMonth, startOfWeek } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import type { RegistroLocal } from '@/database/types'
import { cn } from '@/utils/cn'
import { dataMedia, hojeISO } from '@/utils/datas'
import { CheckAula, MetaAula } from './AulaItem'

type Aula = RegistroLocal<'aula'>
const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']

/** Mês com as aulas pela data prevista. No celular, os dias mostram pontos e a lista do dia aparece abaixo. */
export function VisaoCalendario({ aulas, contexto, aoEditar }: { aulas: Aula[]; contexto: (a: Aula) => string; aoEditar: (a: Aula) => void }) {
  const hoje = hojeISO()
  const primeiraData = aulas.map((a) => a.dataPrevista).filter(Boolean).sort().find((d) => d! >= hoje)
  const [mes, setMes] = useState(() => startOfMonth(new Date(`${primeiraData ?? hoje}T12:00:00`)))
  const [dia, setDia] = useState<string>(primeiraData ?? hoje)

  const porDia = useMemo(() => {
    const mapa = new Map<string, Aula[]>()
    for (const a of aulas) if (a.dataPrevista) mapa.set(a.dataPrevista, [...(mapa.get(a.dataPrevista) ?? []), a])
    return mapa
  }, [aulas])
  const semData = aulas.filter((a) => !a.dataPrevista)
  const dias = eachDayOfInterval({ start: startOfWeek(startOfMonth(mes)), end: endOfWeek(endOfMonth(mes)) })
  const doDia = porDia.get(dia) ?? []

  return (
    <div className="flex flex-col gap-4">
      <Card className="p-3 sm:p-5">
        <div className="mb-3 flex items-center justify-between">
          <Button variante="fantasma" className="px-3" aria-label="Mês anterior" onClick={() => setMes((m) => addMonths(m, -1))}><ChevronLeft size={18} /></Button>
          <h3 className="font-semibold capitalize text-roxo-900" aria-live="polite">{format(mes, 'MMMM yyyy', { locale: ptBR })}</h3>
          <Button variante="fantasma" className="px-3" aria-label="Próximo mês" onClick={() => setMes((m) => addMonths(m, 1))}><ChevronRight size={18} /></Button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-cinza-500">
          {DIAS.map((d) => <div key={d} className="py-1">{d}</div>)}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {dias.map((d) => {
            const iso = format(d, 'yyyy-MM-dd')
            const itens = porDia.get(iso) ?? []
            const selecionado = iso === dia
            return (
              <button
                key={iso}
                type="button"
                onClick={() => setDia(iso)}
                aria-pressed={selecionado}
                aria-label={`${format(d, "d 'de' MMMM", { locale: ptBR })}${itens.length ? `, ${itens.length} ${itens.length === 1 ? 'aula' : 'aulas'}` : ''}`}
                className={cn(
                  'flex min-h-12 flex-col items-stretch rounded-xl border p-1 text-left sm:min-h-24',
                  selecionado ? 'border-roxo-500 bg-lilas-50' : 'border-transparent hover:bg-lilas-50',
                  !isSameMonth(d, mes) && 'opacity-40',
                )}
              >
                <span className={cn('mx-auto grid size-6 place-items-center rounded-full text-xs sm:mx-0', iso === hoje && 'bg-roxo-600 font-semibold text-white')}>
                  {format(d, 'd')}
                </span>
                {itens.length > 0 && (
                  <>
                    <span className="mt-1 flex justify-center gap-0.5 sm:hidden" aria-hidden>
                      {itens.slice(0, 3).map((a) => <span key={a.id} className={cn('size-1.5 rounded-full', a.status === 'concluida' ? 'bg-roxo-500' : 'bg-rosa-300')} />)}
                    </span>
                    <span className="mt-1 hidden flex-col gap-0.5 sm:flex" aria-hidden>
                      {itens.slice(0, 2).map((a) => (
                        <span key={a.id} className={cn('truncate rounded-md px-1.5 py-0.5 text-[11px]', a.status === 'concluida' ? 'bg-lilas-100 text-cinza-500 line-through' : 'bg-rosa-100 text-roxo-900')}>
                          {a.titulo}
                        </span>
                      ))}
                      {itens.length > 2 && <span className="px-1.5 text-[11px] text-cinza-500">+{itens.length - 2}</span>}
                    </span>
                  </>
                )}
              </button>
            )
          })}
        </div>
      </Card>

      <Card>
        <h3 className="mb-2 font-semibold text-roxo-900">{dataMedia(dia)}</h3>
        {doDia.length ? (
          <ul>
            {doDia.map((a) => (
              <li key={a.id} className="flex items-start gap-1">
                <CheckAula aula={a} />
                <div className="min-w-0 flex-1 py-2.5">
                  <button type="button" onClick={() => aoEditar(a)} className="text-left text-sm text-roxo-900 hover:underline">{a.titulo}</button>
                  <p className="text-xs text-cinza-500">{contexto(a)}</p>
                  <MetaAula aula={a} />
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-cinza-500">Nenhuma aula prevista neste dia.</p>
        )}
      </Card>

      {semData.length > 0 && (
        <p className="text-sm text-cinza-500">
          {semData.length} {semData.length === 1 ? 'aula está' : 'aulas estão'} sem data prevista e não {semData.length === 1 ? 'aparece' : 'aparecem'} no calendário.
        </p>
      )}
    </div>
  )
}
