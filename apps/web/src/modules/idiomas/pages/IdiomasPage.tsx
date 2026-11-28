import { Languages, Play, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { PageHeader } from '@/components/PageHeader'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { Progress } from '@/components/ui/Progress'
import { minutosPorSemana, resumoVocabulos } from '@/services/idiomas'
import { hojeISO } from '@/utils/datas'
import { IdiomaFormDialog } from '../IdiomaFormDialog'
import { useIdiomas } from '../hooks'

export function IdiomasPage() {
  const dados = useIdiomas()
  const navegar = useNavigate()
  const [criando, setCriando] = useState(false)
  if (!dados) return null
  const hoje = hojeISO()

  return (
    <div className="animate-entrada">
      <PageHeader titulo="Idiomas" descricao="Vocabulário, notas de gramática e tempo de estudo por idioma." acoes={<Button onClick={() => setCriando(true)}><Plus size={18} aria-hidden /> Novo idioma</Button>} />
      {dados.idiomas.length === 0 ? (
        <EmptyState icone={Languages} titulo="Nenhum idioma ainda" texto="Adicione um idioma para cadastrar palavras, estudar com repetição espaçada e acompanhar o tempo dedicado." acao={<Button onClick={() => setCriando(true)}><Plus size={18} aria-hidden /> Adicionar idioma</Button>} />
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {dados.idiomas.map((i) => {
            const r = resumoVocabulos(dados.vocabulos.filter((v) => v.idiomaId === i.id))
            const semana = minutosPorSemana(dados.sessoes.filter((s) => s.idiomaId === i.id), 1, hoje)[0].minutos
            return (
              <li key={i.id}>
                <Card className="h-full transition hover:-translate-y-0.5 hover:border-lilas-300">
                  <div className="flex items-start justify-between gap-2">
                    <Link to={`/idiomas/${i.id}`} className="min-w-0 flex-1">
                      <h2 className="truncate text-lg font-semibold text-roxo-900">{i.nome}</h2>
                      <p className="text-xs text-cinza-500">Código: {i.codigo}</p>
                    </Link>
                    {r.pendentes > 0 && <Badge tom="roxo">{r.pendentes} para revisar</Badge>}
                  </div>
                  <p className="mt-3 text-sm text-cinza-600">
                    {r.total} {r.total === 1 ? 'palavra' : 'palavras'}{r.total > 0 && <> · {r.dominados} {r.dominados === 1 ? 'dominada' : 'dominadas'}</>}
                  </p>
                  {i.metaSemanalMinutos ? (
                    <div className="mt-3">
                      <div className="mb-1 flex justify-between text-xs text-cinza-600"><span>Meta da semana</span><span className="font-medium text-roxo-700">{semana} de {i.metaSemanalMinutos} min</span></div>
                      <Progress valor={Math.min(100, (semana / i.metaSemanalMinutos) * 100)} rotulo={`Meta semanal de ${i.nome}`} />
                    </div>
                  ) : semana > 0 ? <p className="mt-3 text-xs text-cinza-500">{semana} min nesta semana</p> : null}
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Link to={`/idiomas/${i.id}`} className="inline-flex min-h-11 items-center rounded-xl bg-lilas-100 px-4 text-sm font-medium text-roxo-700 hover:bg-lilas-200">Abrir</Link>
                    {r.pendentes > 0 && <Link to={`/idiomas/${i.id}/estudar`} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-roxo-600 px-4 text-sm font-medium text-white shadow-suave hover:bg-roxo-700"><Play size={16} aria-hidden /> Estudar</Link>}
                  </div>
                </Card>
              </li>
            )
          })}
        </ul>
      )}
      <IdiomaFormDialog aberto={criando} aoFechar={() => setCriando(false)} aoCriar={(id) => navegar(`/idiomas/${id}`)} />
    </div>
  )
}
