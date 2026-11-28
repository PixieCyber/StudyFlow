import { CalendarRange, ChevronRight, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { Progress } from '@/components/ui/Progress'
import { formatarPercentual } from '@/services/progresso'
import { dataCurta } from '@/utils/datas'
import { useCronogramas, useResumoCronogramas } from '../hooks'
import { CronogramaFormDialog } from './formularios'

export function CronogramasSecao({ concursoId }: { concursoId: string }) {
  const navigate = useNavigate()
  const lista = useCronogramas(concursoId)
  const resumo = useResumoCronogramas(concursoId)
  const [criando, setCriando] = useState(false)
  const irPara = (id: string) => navigate(`/concursos/${concursoId}/cronogramas/${id}`)

  return (
    <section>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-roxo-900">Cronogramas</h2>
        <Button variante="suave" onClick={() => setCriando(true)}><Plus size={18} aria-hidden /> Novo cronograma</Button>
      </div>
      {lista && lista.length === 0 ? (
        <EmptyState
          icone={CalendarRange}
          titulo="Nenhum cronograma"
          texto="Cada concurso pode ter cronogramas independentes, divididos em módulos com disciplinas e aulas."
          acao={<Button onClick={() => setCriando(true)}><Plus size={18} aria-hidden /> Criar cronograma</Button>}
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {(lista ?? []).map((cr) => {
            const p = resumo?.get(cr.id)
            return (
              <li key={cr.id}>
                <Link to={`/concursos/${concursoId}/cronogramas/${cr.id}`} className="group flex items-center gap-3 rounded-card border border-lilas-100 bg-white p-4 shadow-suave hover:border-lilas-300">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-3">
                      <span className="truncate font-medium text-roxo-900 group-hover:text-roxo-600">{cr.nome}</span>
                      <span className="shrink-0 text-sm font-medium text-roxo-700">{formatarPercentual(p?.percentual ?? 0)}</span>
                    </div>
                    <Progress valor={p?.percentual ?? 0} rotulo={`Progresso de ${cr.nome}`} className="mt-2" />
                    <p className="mt-1.5 text-xs text-cinza-500">
                      {p ? `${p.modulos} ${p.modulos === 1 ? 'módulo' : 'módulos'} · ${p.concluidos} de ${p.total} aulas` : 'Sem módulos'}
                      {cr.periodoInicio && ` · início ${dataCurta(cr.periodoInicio)}`}
                    </p>
                  </div>
                  <ChevronRight size={18} aria-hidden className="shrink-0 text-cinza-400" />
                </Link>
              </li>
            )
          })}
        </ul>
      )}
      <CronogramaFormDialog aberto={criando} aoFechar={() => setCriando(false)} concursoId={concursoId} aoCriar={irPara} />
    </section>
  )
}
