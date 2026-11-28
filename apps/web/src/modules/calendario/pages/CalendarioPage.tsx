import { addMonths, eachDayOfInterval, endOfMonth, endOfWeek, format, isSameMonth, startOfMonth, startOfWeek } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { CalendarDays, Check, ChevronLeft, ChevronRight, ExternalLink, Pencil, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { PageHeader } from '@/components/PageHeader'
import { Badge, type TomBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import type { RegistroLocal } from '@/database/types'
import { repositorios } from '@/repositories'
import { rotuloGrupo, type GrupoItem, type ItemCalendario } from '@/services/calendario'
import { cn } from '@/utils/cn'
import { dataMedia, hojeISO } from '@/utils/datas'
import { EventoFormDialog } from '../EventoFormDialog'
import { useAgenda } from '../hooks'

const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const GRUPOS = Object.keys(rotuloGrupo) as GrupoItem[]
const corChip: Record<GrupoItem, string> = { estudo: 'bg-lilas-100', prova: 'bg-rosa-200', prazo: 'bg-emerald-100', pessoal: 'bg-lilas-50 border border-lilas-200' }
const corPonto: Record<GrupoItem, string> = { estudo: 'bg-roxo-500', prova: 'bg-rosa-400', prazo: 'bg-emerald-700', pessoal: 'bg-cinza-400' }
const tomGrupo: Record<GrupoItem, TomBadge> = { estudo: 'lilas', prova: 'rosa', prazo: 'verde', pessoal: 'cinza' }

export function CalendarioPage() {
  const hoje = hojeISO()
  const [mes, setMes] = useState(() => startOfMonth(new Date(`${hoje}T12:00:00`)))
  const [dia, setDia] = useState(hoje)
  const [ocultos, setOcultos] = useState<GrupoItem[]>([])
  const [form, setForm] = useState<{ evento?: RegistroLocal<'evento'> } | null>(null)
  const [excluir, setExcluir] = useState<RegistroLocal<'evento'> | null>(null)

  const dias = useMemo(() => eachDayOfInterval({ start: startOfWeek(startOfMonth(mes)), end: endOfWeek(endOfMonth(mes)) }), [mes])
  const de = format(dias[0], 'yyyy-MM-dd')
  const ate = format(dias[dias.length - 1], 'yyyy-MM-dd')
  const agenda = useAgenda(de, ate)

  const porDia = useMemo(() => {
    const m = new Map<string, ItemCalendario[]>()
    for (const i of agenda?.itens ?? []) if (!ocultos.includes(i.grupo)) m.set(i.dia, [...(m.get(i.dia) ?? []), i])
    return m
  }, [agenda, ocultos])

  if (!agenda) return null
  const doDia = porDia.get(dia) ?? []
  const irPara = (d: Date) => { setMes(startOfMonth(d)); setDia(format(d, 'yyyy-MM-dd')) }
  const alternar = (g: GrupoItem) => setOcultos((o) => (o.includes(g) ? o.filter((x) => x !== g) : [...o, g]))
  const eventoDe = (i: ItemCalendario) => agenda.eventos.find((e) => e.id === i.eventoId)

  return (
    <div className="animate-entrada">
      <PageHeader titulo="Calendário" descricao="Aulas, provas, prazos, sessões de estudo e seus compromissos num só lugar." acoes={<Button onClick={() => setForm({})}><Plus size={18} aria-hidden /> Novo evento</Button>} />

      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Mostrar no calendário">
        {GRUPOS.map((g) => {
          const ligado = !ocultos.includes(g)
          return (
            <button key={g} type="button" aria-pressed={ligado} onClick={() => alternar(g)} className={cn('inline-flex min-h-10 items-center gap-2 rounded-full border px-3 text-sm', ligado ? 'border-roxo-500 bg-lilas-50 text-roxo-900' : 'border-lilas-200 text-cinza-500')}>
              <span aria-hidden className={cn('size-2.5 rounded-full', ligado ? corPonto[g] : 'bg-cinza-400')} /> {rotuloGrupo[g]}
            </button>
          )
        })}
      </div>

      <Card className="p-3 sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <Button variante="fantasma" className="px-3" aria-label="Mês anterior" onClick={() => setMes((m) => addMonths(m, -1))}><ChevronLeft size={18} /></Button>
          <div className="flex items-center gap-2">
            <h2 className="font-semibold capitalize text-roxo-900" aria-live="polite">{format(mes, 'MMMM yyyy', { locale: ptBR })}</h2>
            <Button variante="suave" className="min-h-9 px-3 text-xs" onClick={() => irPara(new Date())}>Hoje</Button>
          </div>
          <Button variante="fantasma" className="px-3" aria-label="Próximo mês" onClick={() => setMes((m) => addMonths(m, 1))}><ChevronRight size={18} /></Button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-cinza-500">{DIAS.map((d) => <div key={d} className="py-1">{d}</div>)}</div>
        <div className="grid grid-cols-7 gap-1">
          {dias.map((d) => {
            const iso = format(d, 'yyyy-MM-dd')
            const itens = porDia.get(iso) ?? []
            const sel = iso === dia
            return (
              <button key={iso} type="button" onClick={() => setDia(iso)} aria-pressed={sel}
                aria-label={`${format(d, "d 'de' MMMM", { locale: ptBR })}${itens.length ? `, ${itens.length} ${itens.length === 1 ? 'item' : 'itens'}` : ''}`}
                className={cn('flex min-h-12 flex-col items-stretch rounded-xl border p-1 text-left sm:min-h-24', sel ? 'border-roxo-500 bg-lilas-50' : 'border-transparent hover:bg-lilas-50', !isSameMonth(d, mes) && 'opacity-40')}>
                <span className={cn('mx-auto grid size-6 place-items-center rounded-full text-xs sm:mx-0', iso === hoje && 'bg-roxo-600 font-semibold text-white')}>{format(d, 'd')}</span>
                {itens.length > 0 && (
                  <>
                    <span className="mt-1 flex justify-center gap-0.5 sm:hidden" aria-hidden>{itens.slice(0, 3).map((i) => <span key={i.chave} className={cn('size-1.5 rounded-full', corPonto[i.grupo])} />)}</span>
                    <span className="mt-1 hidden flex-col gap-0.5 sm:flex" aria-hidden>
                      {itens.slice(0, 2).map((i) => <span key={i.chave} className={cn('truncate rounded-md px-1.5 py-0.5 text-[11px] text-roxo-900', corChip[i.grupo], i.concluido && 'text-cinza-500 line-through')}>{i.titulo}</span>)}
                      {itens.length > 2 && <span className="px-1.5 text-[11px] text-cinza-500">+{itens.length - 2}</span>}
                    </span>
                  </>
                )}
              </button>
            )
          })}
        </div>
      </Card>

      <Card className="mt-4">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="font-semibold text-roxo-900">{dataMedia(dia)}</h2>
          <Button variante="suave" className="min-h-10" onClick={() => setForm({})}><Plus size={16} aria-hidden /> Evento neste dia</Button>
        </div>
        {doDia.length === 0 ? (
          <p className="flex items-center gap-2 py-2 text-sm text-cinza-500"><CalendarDays size={16} aria-hidden /> Nada neste dia.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-lilas-100">
            {doDia.map((i) => {
              const ev = i.origem === 'evento' ? eventoDe(i) : undefined
              return (
                <li key={i.chave} className="flex items-start gap-3 py-3">
                  <span className="w-12 shrink-0 pt-0.5 text-xs font-medium text-roxo-700">{i.hora ?? 'Dia todo'}</span>
                  <div className="min-w-0 flex-1">
                    <p className={cn('text-sm text-roxo-900', i.concluido && i.origem !== 'sessao' && 'line-through')}>{i.titulo}{i.concluido && i.origem !== 'sessao' && <Check size={14} aria-label="concluído" className="ml-1 inline text-emerald-700" />}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5"><Badge tom={tomGrupo[i.grupo]}>{rotuloGrupo[i.grupo]}</Badge>{i.detalhe && <span className="text-xs text-cinza-500">{i.detalhe}</span>}</div>
                  </div>
                  {ev ? (
                    <div className="flex shrink-0">
                      <button type="button" aria-label={`Editar ${i.titulo}`} onClick={() => setForm({ evento: ev })} className="grid size-10 place-items-center rounded-lg text-cinza-500 hover:bg-lilas-50"><Pencil size={16} aria-hidden /></button>
                      <button type="button" aria-label={`Excluir ${i.titulo}`} onClick={() => setExcluir(ev)} className="grid size-10 place-items-center rounded-lg text-cinza-500 hover:bg-lilas-50"><Trash2 size={16} aria-hidden /></button>
                    </div>
                  ) : (
                    <Link to={i.link} aria-label={`Abrir ${i.titulo}`} className="grid size-10 shrink-0 place-items-center rounded-lg text-roxo-600 hover:bg-lilas-50"><ExternalLink size={16} aria-hidden /></Link>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </Card>

      <EventoFormDialog aberto={form !== null} aoFechar={() => setForm(null)} evento={form?.evento} diaInicial={dia} />
      <ConfirmDialog aberto={excluir !== null} titulo="Excluir evento" mensagem={excluir?.recorrencia ? `"${excluir.titulo}" se repete: todas as ocorrências serão excluídas.` : `"${excluir?.titulo}" será excluído.`} rotuloConfirmar="Excluir" perigo aoConfirmar={() => repositorios.evento.remover(excluir!.id)} aoFechar={() => setExcluir(null)} />
    </div>
  )
}
