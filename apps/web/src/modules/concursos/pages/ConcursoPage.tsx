import { ArrowDown, ArrowUp, ChevronRight, Copy, FileText, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState } from '@/components/ui/EmptyState'
import { NomeDialog } from '@/components/ui/NomeDialog'
import { Progress } from '@/components/ui/Progress'
import { RowMenu } from '@/components/ui/RowMenu'
import { Tabs } from '@/components/ui/Tabs'
import { CronogramasSecao } from '@/modules/cronogramas/components/CronogramasSecao'
import { CadernoErros } from '@/modules/erros/CadernoErros'
import { PainelQuestoes } from '@/modules/questoes/PainelQuestoes'
import { db } from '@/database'
import type { RegistroLocal } from '@/database/types'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { removerArvore, repositorios } from '@/repositories'
import { duplicarEdital, moverNaLista, reordenar } from '@/services/estrutura'
import { formatarPercentual, progressoConcurso, VAZIO, type Progresso as TProgresso } from '@/services/progresso'
import { Breadcrumb } from '../components/Breadcrumb'
import { ConcursoAcoes } from '../components/ConcursoAcoes'
import { DataProva, detalhesConcurso } from '../components/InfoConcurso'
import { useConcurso, useEditaisDoConcurso, useProgressoEditais } from '../hooks'
import { rotuloSituacao, tomSituacao } from '../rotulos'

type Edital = RegistroLocal<'edital'>

export function ConcursoPage() {
  const { concursoId } = useParams()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const aba = (['editais', 'cronogramas', 'erros', 'questoes'] as const).find((a) => a === params.get('aba')) ?? 'editais'
  const carregado = useConcurso(concursoId)
  const editais = useEditaisDoConcurso(concursoId)
  const progressos = useProgressoEditais(concursoId) as Map<string, TProgresso> | undefined

  const [criandoEdital, setCriandoEdital] = useState(false)
  const [renomeando, setRenomeando] = useState<Edital | null>(null)
  const [excluindo, setExcluindo] = useState<Edital | null>(null)

  if (!carregado) return null
  const concurso = carregado.registro
  if (!concurso) return <NotFoundPage />

  const lista = editais ?? []
  const geral = progressoConcurso(lista.map((e) => progressos?.get(e.id) ?? VAZIO))
  const ids = lista.map((e) => e.id)
  const mover = (id: string, direcao: -1 | 1) => {
    const nova = moverNaLista(ids, id, direcao)
    if (nova) void reordenar(db, 'edital', nova)
  }

  return (
    <div className="animate-entrada">
      <Breadcrumb itens={[{ rotulo: 'Concursos', para: '/concursos' }, { rotulo: concurso.nome }]} />

      <header className="mb-6 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-roxo-900">{concurso.nome}</h1>
          <p className="mt-1 text-sm text-cinza-500">{detalhesConcurso(concurso)}</p>
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
            <Badge tom={tomSituacao[concurso.situacao]}>{rotuloSituacao[concurso.situacao]}</Badge>
            {concurso.arquivado && <Badge tom="cinza">Arquivado</Badge>}
            <DataProva data={concurso.dataProva} />
          </div>
        </div>
        <ConcursoAcoes concurso={concurso} aoExcluir={() => navigate('/concursos', { replace: true })} />
      </header>

      {concurso.observacoes && (
        <Card className="mb-4">
          <p className="whitespace-pre-line text-sm text-cinza-600">{concurso.observacoes}</p>
        </Card>
      )}

      <Tabs
        className="mb-5"
        rotulo="Seções do concurso"
        valor={aba}
        aoMudar={(v) => setParams((p) => { p.set('aba', v); return p }, { replace: true })}
        abas={[
          { valor: 'editais', rotulo: 'Editais' },
          { valor: 'cronogramas', rotulo: 'Cronogramas' },
          { valor: 'erros', rotulo: 'Caderno de erros' },
          { valor: 'questoes', rotulo: 'Questões' },
        ]}
      />

      {aba === 'editais' && (
        <>
      <Card className="mb-8 border-transparent bg-gradient-to-br from-rosa-50 to-lilas-100">
        <div className="mb-2 flex items-end justify-between gap-3">
          <div>
            <h2 className="font-semibold text-roxo-900">Progresso geral</h2>
            <p className="text-xs text-cinza-500">
              {geral.editaisComConteudo
                ? `Média de ${geral.editaisComConteudo} ${geral.editaisComConteudo === 1 ? 'edital' : 'editais'} com assuntos cadastrados`
                : 'Cadastre assuntos em um edital para medir o progresso'}
            </p>
          </div>
          <span className="text-2xl font-semibold text-roxo-700">{formatarPercentual(geral.percentual)}</span>
        </div>
        <Progress valor={geral.percentual} rotulo="Progresso geral do concurso" className="h-3 bg-white/70" />
      </Card>

      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-roxo-900">Editais verticalizados</h2>
        <Button variante="suave" onClick={() => setCriandoEdital(true)}>
          <Plus size={18} aria-hidden /> Novo edital
        </Button>
      </div>

      {editais && lista.length === 0 ? (
        <EmptyState
          icone={FileText}
          titulo="Nenhum edital ainda"
          texto="Um concurso pode ter vários editais verticalizados, cada um com progresso próprio."
          acao={
            <Button onClick={() => setCriandoEdital(true)}>
              <Plus size={18} aria-hidden /> Criar edital
            </Button>
          }
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {lista.map((edital, i) => {
            const p = progressos?.get(edital.id) ?? VAZIO
            return (
              <li key={edital.id} className="flex items-center gap-2 rounded-card border border-lilas-100 bg-white p-4 shadow-suave">
                <Link to={`/concursos/${concurso.id}/editais/${edital.id}`} className="group min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-3">
                    <span className="truncate font-medium text-roxo-900 group-hover:text-roxo-600">{edital.nome}</span>
                    <span className="shrink-0 text-sm font-medium text-roxo-700">{formatarPercentual(p.percentual)}</span>
                  </div>
                  <Progress valor={p.percentual} rotulo={`Progresso de ${edital.nome}`} className="mt-2" />
                  <p className="mt-1.5 text-xs text-cinza-500">
                    {p.total ? `${p.concluidos} de ${p.total} itens estudados` : 'Sem assuntos cadastrados'}
                  </p>
                </Link>
                <RowMenu
                  rotulo={`Ações do edital ${edital.nome}`}
                  acoes={[
                    { rotulo: 'Renomear', icone: Pencil, aoClicar: () => setRenomeando(edital) },
                    { rotulo: 'Duplicar', icone: Copy, aoClicar: () => void duplicarEdital(db, edital.id) },
                    { rotulo: 'Mover para cima', icone: ArrowUp, desabilitada: i === 0, aoClicar: () => mover(edital.id, -1) },
                    { rotulo: 'Mover para baixo', icone: ArrowDown, desabilitada: i === lista.length - 1, aoClicar: () => mover(edital.id, 1) },
                    { rotulo: 'Excluir', icone: Trash2, perigo: true, aoClicar: () => setExcluindo(edital) },
                  ]}
                />
                <ChevronRight size={18} aria-hidden className="hidden shrink-0 text-cinza-400 sm:block" />
              </li>
            )
          })}
        </ul>
      )}

        </>
      )}
      {aba === 'cronogramas' && <CronogramasSecao concursoId={concurso.id} />}
      {aba === 'erros' && <CadernoErros concurso={concurso} />}
      {aba === 'questoes' && <PainelQuestoes concurso={concurso} />}

      <NomeDialog
        aberto={criandoEdital}
        titulo="Novo edital verticalizado"
        rotulo="Nome do edital"
        rotuloSalvar="Criar edital"
        aoSalvar={async (nome) => {
          const ordem = lista.reduce((m, e) => Math.max(m, e.ordem), -1) + 1
          const novo = await repositorios.edital.criar({ concursoId: concurso.id, nome, ordem })
          navigate(`/concursos/${concurso.id}/editais/${novo.id}`)
        }}
        aoFechar={() => setCriandoEdital(false)}
      />
      <NomeDialog
        aberto={renomeando !== null}
        titulo="Renomear edital"
        rotulo="Nome do edital"
        valorInicial={renomeando?.nome}
        aoSalvar={(nome) => repositorios.edital.atualizar(renomeando!.id, { nome })}
        aoFechar={() => setRenomeando(null)}
      />
      <ConfirmDialog
        aberto={excluindo !== null}
        titulo="Excluir edital"
        mensagem={`"${excluindo?.nome}" será excluído com todas as disciplinas e assuntos. Os outros editais não são afetados.`}
        rotuloConfirmar="Excluir"
        perigo
        aoConfirmar={() => removerArvore('edital', excluindo!.id)}
        aoFechar={() => setExcluindo(null)}
      />
    </div>
  )
}
