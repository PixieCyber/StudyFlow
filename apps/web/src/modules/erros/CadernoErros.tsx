import { useLiveQuery } from 'dexie-react-hooks'
import { BookOpenCheck, CheckCheck, ChevronDown, Layers, Pencil, Plus, RotateCcw, Search, Star, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { BarList } from '@/components/charts/BarList'
import { LinhaEvolucao } from '@/components/charts/LinhaEvolucao'
import { Aviso } from '@/components/ui/Aviso'
import { Badge, type TomBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState } from '@/components/ui/EmptyState'
import { Input, Select } from '@/components/ui/Field'
import { RowMenu } from '@/components/ui/RowMenu'
import { StatCard } from '@/components/ui/StatCard'
import { Tabs } from '@/components/ui/Tabs'
import { db } from '@/database'
import type { RegistroLocal } from '@/database/types'
import { useOpcoesConcurso } from '@/modules/concursos/hooks'
import { repositorios } from '@/repositories'
import { formatarTaxa, resumir, taxaErroMensal } from '@/services/desempenho'
import { criarFlashcardDeErro, indicadoresErros, letra, rotuloMes, rotuloMotivo, type Motivo } from '@/services/erros'
import { cn } from '@/utils/cn'
import { dataMedia } from '@/utils/datas'
import { normalizarTexto } from '@/utils/texto'
import { ErroFormDialog } from './ErroFormDialog'

type Erro = RegistroLocal<'erro'>
type Situacao = Erro['situacaoRevisao']
type Ordem = 'recentes' | 'antigos' | 'dificuldade' | 'disciplina'

const rotuloSituacao: Record<Situacao, string> = { pendente: 'Pendente', revisado: 'Revisado', dominado: 'Dominado' }
const tomSituacao: Record<Situacao, TomBadge> = { pendente: 'rosa', revisado: 'lilas', dominado: 'verde' }
const pesoDificuldade = { facil: 0, media: 1, dificil: 2 }

export function CadernoErros({ concurso }: { concurso: RegistroLocal<'concurso'> }) {
  const opcoes = useOpcoesConcurso(concurso.id)
  const erros = useLiveQuery(() => repositorios.erro.listarPor('concursoId', concurso.id), [concurso.id])
  const registros = useLiveQuery(() => repositorios.registroQuestoes.listarPor('concursoId', concurso.id), [concurso.id])

  const [aba, setAba] = useState<'lista' | 'indicadores'>('lista')
  const [form, setForm] = useState<{ erro?: Erro } | null>(null)
  const [excluindo, setExcluindo] = useState<Erro | null>(null)
  const [aberto, setAberto] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [busca, setBusca] = useState('')
  const [fDisc, setFDisc] = useState('')
  const [fMotivo, setFMotivo] = useState('')
  const [fBanca, setFBanca] = useState('')
  const [fSituacao, setFSituacao] = useState('')
  const [ordem, setOrdem] = useState<Ordem>('recentes')

  const nomeDisc = (e: Erro) => (e.disciplinaId ? opcoes?.nomeDisciplina.get(e.disciplinaId) : undefined)
  const nomeTop = (e: Erro) => (e.topicoId ? opcoes?.nomeTopico.get(e.topicoId) : undefined)

  const disciplinasFiltro = useMemo(() => {
    const m = new Map<string, string>()
    for (const d of opcoes?.disciplinas ?? []) m.set(normalizarTexto(d.nome), d.nome)
    return [...m].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'))
  }, [opcoes])
  const bancas = useMemo(() => {
    const m = new Map<string, string>()
    for (const e of erros ?? []) if (e.banca) m.set(normalizarTexto(e.banca), e.banca)
    return [...m].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'))
  }, [erros])

  const filtrados = useMemo(() => {
    const termo = normalizarTexto(busca)
    const lista = (erros ?? []).filter((e) => {
      if (termo && ![e.enunciado, e.explicacao, e.fonte, e.observacoes, nomeTop(e)].some((v) => v && normalizarTexto(v).includes(termo))) return false
      if (fDisc && normalizarTexto(nomeDisc(e) ?? '') !== fDisc) return false
      if (fMotivo && e.motivo !== fMotivo) return false
      if (fBanca && normalizarTexto(e.banca ?? '') !== fBanca) return false
      if (fSituacao && e.situacaoRevisao !== fSituacao) return false
      return true
    })
    const cmp: Record<Ordem, (a: Erro, b: Erro) => number> = {
      recentes: (a, b) => b.data.localeCompare(a.data) || b.createdAt.localeCompare(a.createdAt),
      antigos: (a, b) => a.data.localeCompare(b.data) || a.createdAt.localeCompare(b.createdAt),
      dificuldade: (a, b) => pesoDificuldade[b.dificuldade] - pesoDificuldade[a.dificuldade],
      disciplina: (a, b) => (nomeDisc(a) ?? '~').localeCompare(nomeDisc(b) ?? '~', 'pt-BR'),
    }
    return lista.sort(cmp[ordem])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [erros, opcoes, busca, fDisc, fMotivo, fBanca, fSituacao, ordem])

  const ind = useMemo(
    () => (opcoes && erros ? indicadoresErros(erros, { disciplina: opcoes.nomeDisciplina, topico: opcoes.nomeTopico }) : null),
    [erros, opcoes],
  )
  const temFiltro = Boolean(busca || fDisc || fMotivo || fBanca || fSituacao)
  const situar = (e: Erro, s: Situacao) => void repositorios.erro.atualizar(e.id, { situacaoRevisao: s })

  if (!erros || !opcoes) return null

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Tabs rotulo="Caderno de erros" valor={aba} aoMudar={setAba} abas={[{ valor: 'lista', rotulo: `Erros (${erros.length})` }, { valor: 'indicadores', rotulo: 'Indicadores' }]} />
        <Button onClick={() => setForm({})}><Plus size={18} aria-hidden /> Registrar erro</Button>
      </div>

      {aba === 'lista' && (erros.length === 0 ? (
        <EmptyState icone={BookOpenCheck} titulo="Nenhum erro registrado" texto="Registre as questões que você errou para revisar, encontrar padrões e criar flashcards." />
      ) : (
        <>
          <div className="mb-4 grid grid-cols-2 gap-2 lg:grid-cols-3">
            <label className="relative col-span-2 lg:col-span-1">
              <span className="sr-only">Pesquisar erros</span>
              <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-cinza-400" />
              <Input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Pesquisar no enunciado, explicação…" className="pl-9" />
            </label>
            <Select aria-label="Filtrar por disciplina" value={fDisc} onChange={(e) => setFDisc(e.target.value)}>
              <option value="">Todas as disciplinas</option>
              {disciplinasFiltro.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
            </Select>
            <Select aria-label="Filtrar por motivo" value={fMotivo} onChange={(e) => setFMotivo(e.target.value)}>
              <option value="">Todos os motivos</option>
              {(Object.keys(rotuloMotivo) as Motivo[]).map((m) => <option key={m} value={m}>{rotuloMotivo[m]}</option>)}
            </Select>
            <Select aria-label="Filtrar por banca" value={fBanca} onChange={(e) => setFBanca(e.target.value)}>
              <option value="">Todas as bancas</option>
              {bancas.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
            </Select>
            <Select aria-label="Filtrar por situação" value={fSituacao} onChange={(e) => setFSituacao(e.target.value)}>
              <option value="">Todas as situações</option>
              <option value="pendente">Pendentes</option><option value="revisado">Revisados</option><option value="dominado">Dominados</option>
            </Select>
            <Select aria-label="Ordenar" value={ordem} onChange={(e) => setOrdem(e.target.value as Ordem)}>
              <option value="recentes">Mais recentes</option><option value="antigos">Mais antigos</option>
              <option value="dificuldade">Mais difíceis</option><option value="disciplina">Por disciplina</option>
            </Select>
          </div>
          <p className="mb-2 text-sm text-cinza-500" aria-live="polite">
            {filtrados.length} de {erros.length} {erros.length === 1 ? 'erro' : 'erros'}
            {temFiltro && (
              <button type="button" className="ml-2 font-medium text-roxo-600 underline" onClick={() => { setBusca(''); setFDisc(''); setFMotivo(''); setFBanca(''); setFSituacao('') }}>
                Limpar filtros
              </button>
            )}
          </p>
          <ul className="flex flex-col gap-3">
            {filtrados.map((e) => {
              const expandido = aberto === e.id
              const caminho = [nomeDisc(e), nomeTop(e)].filter(Boolean).join(' › ')
              return (
                <li key={e.id} className="rounded-card border border-lilas-100 bg-white p-4 shadow-suave">
                  <div className="flex items-start gap-2">
                    <button type="button" onClick={() => setAberto(expandido ? null : e.id)} aria-expanded={expandido} className="min-w-0 flex-1 text-left">
                      <p className={cn('whitespace-pre-line text-sm text-roxo-900', !expandido && 'line-clamp-3')}>{e.enunciado}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <Badge tom={tomSituacao[e.situacaoRevisao]}>{rotuloSituacao[e.situacaoRevisao]}</Badge>
                        <Badge tom="cinza">{rotuloMotivo[e.motivo]}</Badge>
                        {caminho && <span className="text-xs text-cinza-500">{caminho}</span>}
                      </div>
                      <p className="mt-1 text-xs text-cinza-500">{[dataMedia(e.data), e.banca, e.fonte].filter(Boolean).join(' · ')}</p>
                    </button>
                    <RowMenu
                      rotulo="Ações do erro"
                      acoes={[
                        { rotulo: 'Editar', icone: Pencil, aoClicar: () => setForm({ erro: e }) },
                        ...(e.situacaoRevisao === 'pendente' ? [{ rotulo: 'Marcar como revisado', icone: CheckCheck, aoClicar: () => situar(e, 'revisado') }] : []),
                        ...(e.situacaoRevisao !== 'dominado' ? [{ rotulo: 'Marcar como dominado', icone: Star, aoClicar: () => situar(e, 'dominado') }] : []),
                        ...(e.situacaoRevisao !== 'pendente' ? [{ rotulo: 'Reabrir', icone: RotateCcw, aoClicar: () => situar(e, 'pendente') }] : []),
                        {
                          rotulo: 'Criar flashcard',
                          icone: Layers,
                          aoClicar: async () => {
                            const r = await criarFlashcardDeErro(db, e.id)
                            setAviso(r.jaExistia ? 'Este erro já tem um flashcard.' : 'Flashcard criado no baralho do concurso.')
                          },
                        },
                        { rotulo: 'Excluir', icone: Trash2, perigo: true, aoClicar: () => setExcluindo(e) },
                      ]}
                    />
                  </div>
                  {expandido && (
                    <div className="mt-3 flex flex-col gap-3 border-t border-lilas-100 pt-3 text-sm">
                      {e.alternativas.length > 0 && (
                        <ol className="flex flex-col gap-1">
                          {e.alternativas.map((a, i) => {
                            const l = letra(i)
                            const correta = e.respostaCorreta?.toUpperCase() === l
                            const escolhida = e.respostaEscolhida?.toUpperCase() === l
                            return (
                              <li key={i} className={cn('rounded-xl px-3 py-1.5', correta ? 'bg-emerald-50 text-emerald-800' : escolhida ? 'bg-rosa-100 text-roxo-900' : 'text-cinza-600')}>
                                <span className="font-medium">{l})</span> {a}
                                {correta && <span className="ml-2 text-xs font-medium">correta</span>}
                                {escolhida && !correta && <span className="ml-2 text-xs font-medium">sua resposta</span>}
                              </li>
                            )
                          })}
                        </ol>
                      )}
                      {!e.alternativas.length && (e.respostaEscolhida || e.respostaCorreta) && (
                        <p className="text-cinza-600">Sua resposta: <strong>{e.respostaEscolhida ?? '—'}</strong> · Correta: <strong>{e.respostaCorreta ?? '—'}</strong></p>
                      )}
                      {e.explicacao && <div><p className="font-medium text-roxo-900">Explicação</p><p className="whitespace-pre-line text-cinza-600">{e.explicacao}</p></div>}
                      {e.observacoes && <div><p className="font-medium text-roxo-900">Observações</p><p className="whitespace-pre-line text-cinza-600">{e.observacoes}</p></div>}
                    </div>
                  )}
                  {!expandido && (e.explicacao || e.alternativas.length > 0) && (
                    <button type="button" onClick={() => setAberto(e.id)} className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-roxo-600">
                      <ChevronDown size={14} aria-hidden /> Ver resposta e explicação
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        </>
      ))}

      {aba === 'indicadores' && ind && (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard rotulo="Erros registrados" valor={String(ind.total)} />
            <StatCard rotulo="Pendentes de revisão" valor={String(erros.filter((e) => e.situacaoRevisao === 'pendente').length)} />
            <StatCard rotulo="Dominados" valor={String(erros.filter((e) => e.situacaoRevisao === 'dominado').length)} />
            <StatCard rotulo="Taxa de erro nas questões" valor={formatarTaxa(resumir(registros ?? []).taxaErro)} detalhe="Registros do módulo Questões" />
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card><h3 className="mb-3 font-semibold text-roxo-900">Motivos mais frequentes</h3>
              <BarList rotulo="Motivos" itens={ind.porMotivo.map((c) => ({ chave: c.chave, rotulo: c.rotulo, valor: c.total }))} /></Card>
            <Card><h3 className="mb-3 font-semibold text-roxo-900">Erros por disciplina</h3>
              <BarList rotulo="Por disciplina" itens={ind.porDisciplina.map((c) => ({ chave: c.chave, rotulo: c.rotulo, valor: c.total }))} vazio="Vincule os erros a disciplinas do edital para ver este indicador." /></Card>
            <Card><h3 className="mb-3 font-semibold text-roxo-900">Erros por assunto</h3>
              <BarList rotulo="Por assunto" itens={ind.porAssunto.slice(0, 10).map((c) => ({ chave: c.chave, rotulo: c.rotulo, valor: c.total }))} vazio="Vincule os erros a assuntos para ver este indicador." /></Card>
            <Card><h3 className="mb-3 font-semibold text-roxo-900">Erros por banca</h3>
              <BarList rotulo="Por banca" itens={ind.porBanca.map((c) => ({ chave: c.chave, rotulo: c.rotulo, valor: c.total }))} /></Card>
            <Card><h3 className="mb-1 font-semibold text-roxo-900">Erros recorrentes</h3>
              <p className="mb-3 text-xs text-cinza-500">Assuntos com dois ou mais erros</p>
              <BarList rotulo="Recorrentes" itens={ind.recorrentes.map((c) => ({ chave: c.chave, rotulo: c.rotulo, valor: c.total }))} vazio="Nenhum assunto com erros repetidos." /></Card>
            <Card><h3 className="mb-1 font-semibold text-roxo-900">Evolução da taxa de erros</h3>
              <p className="mb-3 text-xs text-cinza-500">Por mês, a partir das questões resolvidas</p>
              <LinhaEvolucao titulo="Taxa de erro por mês" dados={taxaErroMensal(registros ?? []).map((m) => ({ ...m, rotulo: rotuloMes(m.mes) }))} eixoX="rotulo" sufixo="%" maximo={100} series={[{ chave: 'taxaErro', nome: 'Taxa de erro', cor: '#ea86b9' }]} /></Card>
          </div>
          <Card><h3 className="mb-3 font-semibold text-roxo-900">Erros registrados por mês</h3>
            <LinhaEvolucao titulo="Erros por mês" dados={ind.porMes.map((m) => ({ ...m, rotulo: rotuloMes(m.mes) }))} eixoX="rotulo" series={[{ chave: 'erros', nome: 'Erros', cor: '#8f6fd1' }]} /></Card>
        </div>
      )}

      <ErroFormDialog aberto={form !== null} aoFechar={() => setForm(null)} concurso={concurso} opcoes={opcoes} erro={form?.erro} />
      <ConfirmDialog aberto={excluindo !== null} titulo="Excluir erro" mensagem="Este erro será excluído do caderno. Flashcards criados a partir dele continuam existindo." rotuloConfirmar="Excluir" perigo aoConfirmar={() => repositorios.erro.remover(excluindo!.id)} aoFechar={() => setExcluindo(null)} />
      <Aviso mensagem={aviso} aoFechar={() => setAviso(null)} />
    </div>
  )
}
