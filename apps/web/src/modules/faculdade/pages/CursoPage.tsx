import { ExternalLink, Pencil, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState } from '@/components/ui/EmptyState'
import { Progress } from '@/components/ui/Progress'
import { RowMenu } from '@/components/ui/RowMenu'
import { StatCard } from '@/components/ui/StatCard'
import type { RegistroLocal } from '@/database/types'
import { Breadcrumb } from '@/modules/concursos/components/Breadcrumb'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { removerArvore, repositorios } from '@/repositories'
import { formatarNota, mediaDe, pendentesComPrazo, progressoAtividades, rotuloTipoAtividade } from '@/services/faculdade'
import { formatarDuracao } from '@/services/painel'
import { hojeISO } from '@/utils/datas'
import { AtividadeFormDialog } from '../AtividadeFormDialog'
import { CursoFormDialog } from '../CursoFormDialog'
import { DisciplinaCursoFormDialog } from '../DisciplinaCursoFormDialog'
import { useCurso } from '../hooks'
import { PrazoItem } from './PrazoItem'

type Disciplina = RegistroLocal<'disciplinaCurso'>
type Atividade = RegistroLocal<'atividade'>

export function CursoPage() {
  const { cursoId } = useParams()
  const navegar = useNavigate()
  const carregado = useCurso(cursoId)
  const [editando, setEditando] = useState(false)
  const [excluindo, setExcluindo] = useState(false)
  const [formDisc, setFormDisc] = useState<{ d?: Disciplina } | null>(null)
  const [excluirDisc, setExcluirDisc] = useState<Disciplina | null>(null)
  const [formAtiv, setFormAtiv] = useState<{ a?: Atividade; disciplinaId?: string } | null>(null)
  const [excluirAtiv, setExcluirAtiv] = useState<Atividade | null>(null)
  const hoje = hojeISO()

  const grupos = useMemo(() => {
    const mapa = new Map<string, Disciplina[]>()
    for (const d of carregado?.disciplinas ?? []) mapa.set(d.semestre ?? '', [...(mapa.get(d.semestre ?? '') ?? []), d])
    return [...mapa.entries()]
      .sort(([a], [b]) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b, 'pt-BR', { numeric: true })))
      .map(([semestre, lista]) => ({ semestre, lista: lista.sort((x, y) => x.nome.localeCompare(y.nome, 'pt-BR')) }))
  }, [carregado?.disciplinas])

  if (!carregado) return null
  const curso = carregado.registro
  if (!curso) return <NotFoundPage />
  const disciplinas = carregado.disciplinas ?? []
  const atividades = carregado.atividades ?? []
  const prog = progressoAtividades(atividades)
  const nomeDisc = new Map(disciplinas.map((d) => [d.id, d.nome]))
  const prazos = pendentesComPrazo(atividades).slice(0, 6)
  const segundos = (carregado.sessoes ?? []).reduce((a, s) => a + s.duracaoSegundos, 0)

  return (
    <div className="animate-entrada">
      <Breadcrumb itens={[{ rotulo: 'Faculdade e cursos', para: curso.tipo === 'livre' ? '/faculdade?aba=livres' : '/faculdade' }, { rotulo: curso.nome }]} />
      <header className="mb-5 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-semibold tracking-tight text-roxo-900">{curso.nome}</h1>
          <p className="mt-1 text-sm text-cinza-500">{[curso.tipo === 'graduacao' ? 'Graduação' : 'Curso livre', curso.instituicao, curso.cargaHorariaHoras !== undefined ? `${curso.cargaHorariaHoras} h` : undefined].filter(Boolean).join(' · ')}</p>
          {curso.observacoes && <p className="mt-2 whitespace-pre-line text-sm text-cinza-600">{curso.observacoes}</p>}
        </div>
        <RowMenu rotulo="Ações do curso" acoes={[
          { rotulo: 'Editar', icone: Pencil, aoClicar: () => setEditando(true) },
          { rotulo: 'Excluir', icone: Trash2, perigo: true, aoClicar: () => setExcluindo(true) },
        ]} />
      </header>

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard rotulo="Disciplinas" valor={String(disciplinas.length)} />
        <StatCard rotulo="Atividades concluídas" valor={prog.total ? `${prog.concluidas} de ${prog.total}` : '—'} />
        <StatCard rotulo="Média geral" valor={formatarNota(mediaDe(atividades))} detalhe="Escala de 0 a 10" />
        <StatCard rotulo="Tempo estudado" valor={segundos ? formatarDuracao(segundos) : '—'} detalhe="Sessões do Pomodoro" />
      </div>

      {prazos.length > 0 && (
        <Card className="mb-5">
          <h2 className="mb-3 font-semibold text-roxo-900">Próximos prazos</h2>
          <ul className="flex flex-col gap-2">{prazos.map((a) => <PrazoItem key={a.id} atividade={a} hoje={hoje} detalhe={nomeDisc.get(a.disciplinaCursoId) ?? ''} />)}</ul>
        </Card>
      )}

      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="font-semibold text-roxo-900">Disciplinas</h2>
        <Button onClick={() => setFormDisc({})}><Plus size={18} aria-hidden /> Nova disciplina</Button>
      </div>

      {disciplinas.length === 0 ? (
        <EmptyState icone={Plus} titulo="Nenhuma disciplina ainda" texto="Adicione as disciplinas para lançar aulas, trabalhos, provas e notas." acao={<Button onClick={() => setFormDisc({})}><Plus size={18} aria-hidden /> Nova disciplina</Button>} />
      ) : (
        <div className="flex flex-col gap-6">
          {grupos.map(({ semestre, lista }) => (
            <section key={semestre} aria-label={semestre ? `Semestre ${semestre}` : 'Sem semestre'}>
              {grupos.length > 1 || semestre ? <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-cinza-500">{semestre || 'Sem semestre'}</h3> : null}
              <ul className="grid gap-3 lg:grid-cols-2">
                {lista.map((d) => {
                  const ativ = atividades.filter((a) => a.disciplinaCursoId === d.id).sort((a, b) => (a.prazo ?? '9').localeCompare(b.prazo ?? '9'))
                  const p = progressoAtividades(ativ)
                  const media = mediaDe(ativ)
                  return (
                    <li key={d.id}>
                      <Card className="h-full">
                        <div className="flex items-start gap-2">
                          <div className="min-w-0 flex-1">
                            <h4 className="truncate font-semibold text-roxo-900">{d.nome}</h4>
                            <p className="truncate text-xs text-cinza-500">{[d.professor, d.cargaHorariaHoras !== undefined ? `${d.cargaHorariaHoras} h` : undefined].filter(Boolean).join(' · ')}</p>
                          </div>
                          {media !== null && <Badge tom="lilas">Média {formatarNota(media)}</Badge>}
                          <RowMenu rotulo={`Ações da disciplina ${d.nome}`} acoes={[
                            { rotulo: 'Editar', icone: Pencil, aoClicar: () => setFormDisc({ d }) },
                            { rotulo: 'Excluir', icone: Trash2, perigo: true, aoClicar: () => setExcluirDisc(d) },
                          ]} />
                        </div>
                        {d.materiais.length > 0 && (
                          <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
                            {d.materiais.map((m, i) => <li key={i}><a href={m.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-roxo-600 underline">{m.titulo} <ExternalLink size={11} aria-hidden /></a></li>)}
                          </ul>
                        )}
                        {d.observacoes && <p className="mt-2 whitespace-pre-line text-xs text-cinza-600">{d.observacoes}</p>}
                        {p.total > 0 && (
                          <div className="mt-3">
                            <div className="mb-1 flex justify-between text-xs text-cinza-600"><span>Concluídas</span><span className="font-medium text-roxo-700">{p.concluidas} de {p.total}</span></div>
                            <Progress valor={p.percentual} rotulo={`Progresso de ${d.nome}`} />
                          </div>
                        )}
                        <ul className="mt-3 flex flex-col gap-1.5">
                          {ativ.map((a) => (
                            <li key={a.id} className="flex items-center gap-2 text-sm">
                              <input type="checkbox" className="size-5 shrink-0 accent-roxo-600" checked={a.concluida} aria-label={`Marcar "${a.titulo}" como concluída`} onChange={() => void repositorios.atividade.atualizar(a.id, { concluida: !a.concluida })} />
                              <button type="button" onClick={() => setFormAtiv({ a })} className="min-w-0 flex-1 truncate text-left text-roxo-900">{a.titulo}</button>
                              <Badge tom="cinza">{rotuloTipoAtividade[a.tipo]}</Badge>
                              {a.nota !== undefined && <span className="shrink-0 text-xs font-medium text-roxo-700">{formatarNota(a.nota)}/{formatarNota(a.notaMaxima ?? 10)}</span>}
                              <button type="button" aria-label={`Excluir ${a.titulo}`} onClick={() => setExcluirAtiv(a)} className="grid size-8 shrink-0 place-items-center rounded-lg text-cinza-400 hover:bg-lilas-50"><Trash2 size={14} aria-hidden /></button>
                            </li>
                          ))}
                        </ul>
                        <Button variante="suave" className="mt-3 min-h-10" onClick={() => setFormAtiv({ disciplinaId: d.id })}><Plus size={16} aria-hidden /> Atividade</Button>
                      </Card>
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
        </div>
      )}

      <CursoFormDialog aberto={editando} aoFechar={() => setEditando(false)} curso={curso} />
      <ConfirmDialog aberto={excluindo} titulo="Excluir" mensagem={`"${curso.nome}" será excluído com ${disciplinas.length} disciplina(s), ${atividades.length} atividade(s) e os baralhos ligados a ele. As sessões de estudo continuam no histórico.`} rotuloConfirmar="Excluir" perigo aoConfirmar={async () => { await removerArvore('curso', curso.id); navegar('/faculdade') }} aoFechar={() => setExcluindo(false)} />
      <DisciplinaCursoFormDialog aberto={formDisc !== null} aoFechar={() => setFormDisc(null)} cursoId={curso.id} disciplina={formDisc?.d} />
      <ConfirmDialog aberto={excluirDisc !== null} titulo="Excluir disciplina" mensagem={`"${excluirDisc?.nome}" será excluída com as atividades dela.`} rotuloConfirmar="Excluir" perigo aoConfirmar={() => removerArvore('disciplinaCurso', excluirDisc!.id)} aoFechar={() => setExcluirDisc(null)} />
      <AtividadeFormDialog aberto={formAtiv !== null} aoFechar={() => setFormAtiv(null)} cursoId={curso.id} disciplinas={disciplinas} disciplinaInicial={formAtiv?.disciplinaId} atividade={formAtiv?.a} />
      <ConfirmDialog aberto={excluirAtiv !== null} titulo="Excluir atividade" mensagem={`"${excluirAtiv?.titulo}" será excluída.`} rotuloConfirmar="Excluir" perigo aoConfirmar={() => repositorios.atividade.remover(excluirAtiv!.id)} aoFechar={() => setExcluirAtiv(null)} />
    </div>
  )
}
