import { CalendarRange, ChevronsDownUp, ChevronsUpDown, Copy, Pencil, Plus, Trash2 } from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState } from '@/components/ui/EmptyState'
import { LoteDialog } from '@/components/ui/LoteDialog'
import { NomeDialog } from '@/components/ui/NomeDialog'
import { Progress } from '@/components/ui/Progress'
import { RowMenu } from '@/components/ui/RowMenu'
import { Tabs } from '@/components/ui/Tabs'
import { db } from '@/database'
import type { RegistroLocal } from '@/database/types'
import { Breadcrumb } from '@/modules/concursos/components/Breadcrumb'
import { useConcurso } from '@/modules/concursos/hooks'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { removerArvore, repositorios } from '@/repositories'
import { criarAulasEmLote, duplicarCronograma, duplicarModulo } from '@/services/cronograma'
import { moverNaLista, reordenar } from '@/services/estrutura'
import { formatarPercentual } from '@/services/progresso'
import { formatarHoras, progressoAulas, progressoPorModulo } from '@/services/progressoCronograma'
import { dataCurta } from '@/utils/datas'
import { AulaFormDialog, CronogramaFormDialog, DisciplinaModuloDialog, ModuloFormDialog } from '../components/formularios'
import { ModuloSecao } from '../components/ModuloSecao'
import { VisaoCalendario } from '../components/VisaoCalendario'
import { VisaoQuadro } from '../components/VisaoQuadro'
import { useCronograma, useEstruturaCronograma } from '../hooks'

type Modulo = RegistroLocal<'modulo'>
type Md = RegistroLocal<'moduloDisciplina'>
type Aula = RegistroLocal<'aula'>
type Visao = 'lista' | 'calendario' | 'quadro'
type Excluir = { tipo: 'cronograma' } | { tipo: 'modulo'; r: Modulo } | { tipo: 'moduloDisciplina'; r: Md } | { tipo: 'aula'; r: Aula }

export function CronogramaPage() {
  const { concursoId, cronogramaId } = useParams()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const visao = (['lista', 'calendario', 'quadro'].includes(params.get('visao') ?? '') ? params.get('visao') : 'lista') as Visao
  const concurso = useConcurso(concursoId)
  const cron = useCronograma(cronogramaId)
  const estrutura = useEstruturaCronograma(cronogramaId)
  const disciplinasEdital = useLiveQuery(async () => {
    if (!concursoId) return []
    const [editais, discs] = await Promise.all([repositorios.edital.listarPor('concursoId', concursoId), repositorios.disciplina.listarPor('concursoId', concursoId)])
    const nomeEdital = new Map(editais.map((e) => [e.id, e.nome]))
    return discs.sort((a, b) => a.ordem - b.ordem).map((d) => ({ id: d.id, nome: d.nome, edital: nomeEdital.get(d.editalId) ?? 'Edital' }))
  }, [concursoId])

  const [editandoCron, setEditandoCron] = useState(false)
  const [moduloForm, setModuloForm] = useState<{ modulo?: Modulo } | null>(null)
  const [discModulo, setDiscModulo] = useState<Modulo | null>(null)
  const [aulasMd, setAulasMd] = useState<Md | null>(null)
  const [renomeandoMd, setRenomeandoMd] = useState<Md | null>(null)
  const [aulaEditando, setAulaEditando] = useState<Aula | null>(null)
  const [excluindo, setExcluindo] = useState<Excluir | null>(null)
  const [recolhidos, setRecolhidos] = useState<Set<string>>(new Set())

  const { modulos = [], mds = [], aulas = [] } = estrutura ?? {}
  const porModulo = useMemo(() => progressoPorModulo(aulas, mds), [aulas, mds])
  const geral = useMemo(() => progressoAulas(aulas), [aulas])
  const contexto = useMemo(() => {
    const md = new Map(mds.map((m) => [m.id, m]))
    const mod = new Map(modulos.map((m) => [m.id, m.nome]))
    return (a: Aula) => {
      const x = md.get(a.moduloDisciplinaId)
      return x ? `${mod.get(x.moduloId) ?? ''} · ${x.nome}` : ''
    }
  }, [mds, modulos])

  if (!concurso || !cron) return null
  const c = concurso.registro
  const cr = cron.registro
  if (!c || !cr || cr.concursoId !== c.id) return <NotFoundPage />

  const reordenarIds = (entidade: 'modulo' | 'moduloDisciplina' | 'aula', ids: string[], id: string, d: -1 | 1) => {
    const nova = moverNaLista(ids, id, d)
    if (nova) void reordenar(db, entidade, nova)
  }
  const proxOrdem = (l: Array<{ ordem: number }>) => l.reduce((m, x) => Math.max(m, x.ordem), -1) + 1
  const todosRecolhidos = modulos.length > 0 && modulos.every((m) => recolhidos.has(m.id))

  return (
    <div className="animate-entrada">
      <Breadcrumb itens={[{ rotulo: 'Concursos', para: '/concursos' }, { rotulo: c.nome, para: `/concursos/${c.id}?aba=cronogramas` }, { rotulo: cr.nome }]} />

      <header className="mb-5 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-roxo-900">{cr.nome}</h1>
          {(cr.periodoInicio || cr.periodoFim) && (
            <p className="mt-1 text-sm text-cinza-500">{[cr.periodoInicio && dataCurta(cr.periodoInicio), cr.periodoFim && dataCurta(cr.periodoFim)].filter(Boolean).join(' a ')}</p>
          )}
        </div>
        <RowMenu
          rotulo="Ações do cronograma"
          acoes={[
            { rotulo: 'Editar cronograma', icone: Pencil, aoClicar: () => setEditandoCron(true) },
            { rotulo: 'Duplicar', icone: Copy, aoClicar: async () => navigate(`/concursos/${c.id}/cronogramas/${await duplicarCronograma(db, cr.id)}`) },
            { rotulo: 'Excluir', icone: Trash2, perigo: true, aoClicar: () => setExcluindo({ tipo: 'cronograma' }) },
          ]}
        />
      </header>

      <Card className="mb-5 border-transparent bg-gradient-to-br from-rosa-50 to-lilas-100">
        <div className="mb-2 flex items-end justify-between gap-3">
          <div>
            <h2 className="font-semibold text-roxo-900">Progresso do cronograma</h2>
            <p className="text-xs text-cinza-500">
              {geral.total ? `${geral.concluidos} de ${geral.total} aulas concluídas` : 'Crie módulos, disciplinas e aulas'}
              {geral.minutosPrevistos > 0 && ` · ${formatarHoras(geral.minutosConcluidos)} de ${formatarHoras(geral.minutosPrevistos)}`}
            </p>
          </div>
          <span className="text-2xl font-semibold text-roxo-700">{formatarPercentual(geral.percentual)}</span>
        </div>
        <Progress valor={geral.percentual} rotulo="Progresso do cronograma" className="h-3 bg-white/70" />
      </Card>

      {estrutura && modulos.length === 0 ? (
        <EmptyState
          icone={CalendarRange}
          titulo="Nenhum módulo ainda"
          texto="Divida o cronograma em módulos (B1, B2, I1, Revisão…). Não há limite de módulos, disciplinas ou aulas."
          acao={<Button onClick={() => setModuloForm({})}><Plus size={18} aria-hidden /> Criar módulo</Button>}
        />
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <Tabs
              rotulo="Visualização"
              valor={visao}
              aoMudar={(v) => setParams((p) => { p.set('visao', v); return p }, { replace: true })}
              abas={[{ valor: 'lista', rotulo: 'Lista' }, { valor: 'calendario', rotulo: 'Calendário' }, { valor: 'quadro', rotulo: 'Quadro' }]}
            />
            {visao === 'lista' && (
              <div className="flex gap-2">
                <Button variante="fantasma" onClick={() => setRecolhidos(todosRecolhidos ? new Set() : new Set(modulos.map((m) => m.id)))}>
                  {todosRecolhidos ? <ChevronsUpDown size={16} aria-hidden /> : <ChevronsDownUp size={16} aria-hidden />}
                  {todosRecolhidos ? 'Expandir' : 'Recolher'}
                </Button>
                <Button variante="suave" onClick={() => setModuloForm({})}><Plus size={16} aria-hidden /> Módulo</Button>
              </div>
            )}
          </div>

          {visao === 'lista' && (
            <>
              <nav aria-label="Visão geral dos módulos" className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
                {modulos.map((m) => {
                  const p = porModulo.get(m.id)
                  return (
                    <a key={m.id} href={`#modulo-${m.id}`} onClick={() => setRecolhidos((s) => { const n = new Set(s); n.delete(m.id); return n })} className="rounded-2xl border border-lilas-100 bg-white p-3 shadow-suave hover:border-lilas-300">
                      <div className="flex items-center justify-between gap-2 text-sm">
                        <span className="truncate font-medium text-roxo-900">{m.nome}</span>
                        <span className="text-xs font-medium text-roxo-700">{formatarPercentual(p?.percentual ?? 0)}</span>
                      </div>
                      <Progress valor={p?.percentual ?? 0} rotulo={`Progresso do módulo ${m.nome}`} className="mt-2 h-1.5" />
                    </a>
                  )
                })}
              </nav>
              <div className="flex flex-col gap-3">
                {modulos.map((m, i) => (
                  <ModuloSecao
                    key={m.id}
                    modulo={m}
                    mds={mds.filter((x) => x.moduloId === m.id)}
                    aulas={aulas}
                    progresso={porModulo.get(m.id) ?? progressoAulas([])}
                    primeiro={i === 0}
                    ultimo={i === modulos.length - 1}
                    recolhido={recolhidos.has(m.id)}
                    aoAlternar={() => setRecolhidos((s) => { const n = new Set(s); if (n.has(m.id)) n.delete(m.id); else n.add(m.id); return n })}
                    aoEditarModulo={(modulo) => setModuloForm({ modulo })}
                    aoDuplicarModulo={(modulo) => void duplicarModulo(db, modulo.id)}
                    aoMoverModulo={(modulo, d) => reordenarIds('modulo', modulos.map((x) => x.id), modulo.id, d)}
                    aoExcluirModulo={(r) => setExcluindo({ tipo: 'modulo', r })}
                    aoAdicionarDisciplina={setDiscModulo}
                    aoAdicionarAulas={setAulasMd}
                    aoRenomearMd={setRenomeandoMd}
                    aoMoverMd={(md, irmas, d) => reordenarIds('moduloDisciplina', irmas.map((x) => x.id), md.id, d)}
                    aoExcluirMd={(r) => setExcluindo({ tipo: 'moduloDisciplina', r })}
                    aoEditarAula={setAulaEditando}
                    aoMoverAula={(a, irmas, d) => reordenarIds('aula', irmas.map((x) => x.id), a.id, d)}
                    aoExcluirAula={(r) => setExcluindo({ tipo: 'aula', r })}
                  />
                ))}
              </div>
            </>
          )}
          {visao === 'calendario' && <VisaoCalendario aulas={aulas} contexto={contexto} aoEditar={setAulaEditando} />}
          {visao === 'quadro' && <VisaoQuadro aulas={aulas} contexto={contexto} aoEditar={setAulaEditando} />}
        </>
      )}

      <CronogramaFormDialog aberto={editandoCron} aoFechar={() => setEditandoCron(false)} concursoId={c.id} cronograma={cr} />
      <ModuloFormDialog aberto={moduloForm !== null} aoFechar={() => setModuloForm(null)} cronograma={cr} modulo={moduloForm?.modulo} proximaOrdem={proxOrdem(modulos)} />
      <DisciplinaModuloDialog
        aberto={discModulo !== null}
        aoFechar={() => setDiscModulo(null)}
        modulo={discModulo}
        disciplinasEdital={disciplinasEdital ?? []}
        proximaOrdem={proxOrdem(mds.filter((x) => x.moduloId === discModulo?.id))}
      />
      <LoteDialog
        aberto={aulasMd !== null}
        titulo={`Aulas de ${aulasMd?.nome ?? ''}`}
        rotulo="Títulos das aulas"
        dica="Uma aula por linha. Depois, toque na aula para definir data, duração, link e descrição."
        semNiveis
        aoSalvar={(texto) => criarAulasEmLote(db, { concursoId: c.id, moduloDisciplinaId: aulasMd!.id }, texto)}
        aoFechar={() => setAulasMd(null)}
      />
      <NomeDialog
        aberto={renomeandoMd !== null}
        titulo="Renomear disciplina do módulo"
        rotulo="Nome"
        valorInicial={renomeandoMd?.nome}
        aoSalvar={(nome) => repositorios.moduloDisciplina.atualizar(renomeandoMd!.id, { nome })}
        aoFechar={() => setRenomeandoMd(null)}
      />
      <AulaFormDialog aberto={aulaEditando !== null} aoFechar={() => setAulaEditando(null)} aula={aulaEditando} />
      <ConfirmDialog
        aberto={excluindo !== null}
        titulo="Excluir"
        mensagem={
          excluindo?.tipo === 'cronograma'
            ? `"${cr.nome}" será excluído com todos os módulos e aulas.`
            : excluindo?.tipo === 'modulo'
              ? `O módulo "${excluindo.r.nome}" será excluído com as disciplinas e aulas dele.`
              : excluindo?.tipo === 'moduloDisciplina'
                ? `"${excluindo.r.nome}" será removida deste módulo junto com as aulas. A disciplina do edital não é afetada.`
                : excluindo?.tipo === 'aula'
                  ? `A aula "${excluindo.r.titulo}" será excluída.`
                  : ''
        }
        rotuloConfirmar="Excluir"
        perigo
        aoConfirmar={async () => {
          if (!excluindo) return
          if (excluindo.tipo === 'cronograma') {
            await removerArvore('cronograma', cr.id)
            navigate(`/concursos/${c.id}?aba=cronogramas`, { replace: true })
          } else await removerArvore(excluindo.tipo, excluindo.r.id)
        }}
        aoFechar={() => setExcluindo(null)}
      />
    </div>
  )
}
