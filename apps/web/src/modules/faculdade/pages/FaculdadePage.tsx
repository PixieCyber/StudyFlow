import { GraduationCap, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { PageHeader } from '@/components/PageHeader'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { Progress } from '@/components/ui/Progress'
import { Tabs } from '@/components/ui/Tabs'
import { formatarNota, mediaDe, pendentesComPrazo, progressoAtividades } from '@/services/faculdade'
import { hojeISO } from '@/utils/datas'
import { CursoFormDialog } from '../CursoFormDialog'
import { useCursos } from '../hooks'
import { PrazoItem } from './PrazoItem'

export function FaculdadePage() {
  const dados = useCursos()
  const navegar = useNavigate()
  const [params, setParams] = useSearchParams()
  const aba = params.get('aba') === 'livres' ? 'livres' : 'faculdade'
  const [criando, setCriando] = useState(false)
  const hoje = hojeISO()

  const tipo = aba === 'faculdade' ? 'graduacao' : 'livre'
  const cursos = useMemo(() => (dados?.cursos ?? []).filter((c) => c.tipo === tipo), [dados, tipo])
  const prazos = useMemo(() => {
    if (!dados) return []
    const nome = new Map(dados.cursos.map((c) => [c.id, c.nome]))
    const disc = new Map(dados.disciplinas.map((d) => [d.id, d.nome]))
    return pendentesComPrazo(dados.atividades).slice(0, 8).map((a) => ({ a, curso: nome.get(a.cursoId) ?? '', disciplina: disc.get(a.disciplinaCursoId) ?? '' }))
  }, [dados])

  if (!dados) return null

  return (
    <div className="animate-entrada">
      <PageHeader titulo="Faculdade e cursos" descricao="Disciplinas, aulas, trabalhos, provas, notas e prazos." acoes={<Button onClick={() => setCriando(true)}><Plus size={18} aria-hidden /> {aba === 'faculdade' ? 'Nova graduação' : 'Novo curso'}</Button>} />
      <Tabs rotulo="Tipo" className="mb-4" valor={aba} aoMudar={(a) => setParams(a === 'faculdade' ? {} : { aba: a })} abas={[
        { valor: 'faculdade', rotulo: `Faculdade (${dados.cursos.filter((c) => c.tipo === 'graduacao').length})` },
        { valor: 'livres', rotulo: `Cursos livres (${dados.cursos.filter((c) => c.tipo === 'livre').length})` },
      ]} />

      {prazos.length > 0 && (
        <Card className="mb-5">
          <h2 className="mb-3 font-semibold text-roxo-900">Próximos prazos</h2>
          <ul className="flex flex-col gap-2">{prazos.map(({ a, curso, disciplina }) => <PrazoItem key={a.id} atividade={a} hoje={hoje} detalhe={`${curso} › ${disciplina}`} />)}</ul>
        </Card>
      )}

      {cursos.length === 0 ? (
        <EmptyState icone={GraduationCap} titulo={aba === 'faculdade' ? 'Nenhuma graduação cadastrada' : 'Nenhum curso livre cadastrado'} texto="Cadastre disciplinas e acompanhe aulas, trabalhos, provas e notas." acao={<Button onClick={() => setCriando(true)}><Plus size={18} aria-hidden /> {aba === 'faculdade' ? 'Nova graduação' : 'Novo curso'}</Button>} />
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {cursos.map((c) => {
            const discs = dados.disciplinas.filter((d) => d.cursoId === c.id)
            const ativ = dados.atividades.filter((a) => a.cursoId === c.id)
            const p = progressoAtividades(ativ)
            const media = mediaDe(ativ)
            return (
              <li key={c.id}>
                <Link to={`/faculdade/${c.id}`} className="block h-full rounded-card border border-lilas-100 bg-white p-5 shadow-suave transition hover:-translate-y-0.5 hover:border-lilas-300">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0"><h2 className="truncate text-lg font-semibold text-roxo-900">{c.nome}</h2>{c.instituicao && <p className="truncate text-xs text-cinza-500">{c.instituicao}</p>}</div>
                    {media !== null && <Badge tom="lilas">Média {formatarNota(media)}</Badge>}
                  </div>
                  <p className="mt-3 text-sm text-cinza-600">{discs.length} {discs.length === 1 ? 'disciplina' : 'disciplinas'} · {p.total} {p.total === 1 ? 'atividade' : 'atividades'}</p>
                  {p.total > 0 && (
                    <div className="mt-3">
                      <div className="mb-1 flex justify-between text-xs text-cinza-600"><span>Atividades concluídas</span><span className="font-medium text-roxo-700">{p.concluidas} de {p.total}</span></div>
                      <Progress valor={p.percentual} rotulo={`Progresso de ${c.nome}`} />
                    </div>
                  )}
                </Link>
              </li>
            )
          })}
        </ul>
      )}
      <CursoFormDialog aberto={criando} aoFechar={() => setCriando(false)} tipoInicial={tipo} aoCriar={(id) => navegar(`/faculdade/${id}`)} />
    </div>
  )
}
