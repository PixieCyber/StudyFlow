import { ChevronDown, Pencil, Play, Plus, Search, Shuffle, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { BarList } from '@/components/charts/BarList'
import { Badge, type TomBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState } from '@/components/ui/EmptyState'
import { Input, Select } from '@/components/ui/Field'
import { Progress } from '@/components/ui/Progress'
import { RowMenu } from '@/components/ui/RowMenu'
import { StatCard } from '@/components/ui/StatCard'
import { Tabs } from '@/components/ui/Tabs'
import type { RegistroLocal } from '@/database/types'
import { Breadcrumb } from '@/modules/concursos/components/Breadcrumb'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { removerArvore, repositorios } from '@/repositories'
import { ehMandarim, minutosPorSemana, resumoVocabulos, rotuloTom } from '@/services/idiomas'
import { formatarDuracao } from '@/services/painel'
import { situacaoCartao, type SituacaoCartao } from '@/services/sm2'
import { cn } from '@/utils/cn'
import { hojeISO } from '@/utils/datas'
import { normalizarTexto } from '@/utils/texto'
import { IdiomaFormDialog } from '../IdiomaFormDialog'
import { NotaFormDialog, rotuloTipoNota } from '../NotaFormDialog'
import { BotaoOuvir } from '../Pronuncia'
import { VocaboloFormDialog } from '../VocaboloFormDialog'
import { useIdioma } from '../hooks'

type Vocabulo = RegistroLocal<'vocabulo'>
type Nota = RegistroLocal<'notaIdioma'>
const rotuloSit: Record<SituacaoCartao, string> = { novo: 'Nova', vencido: 'Para revisar', em_dia: 'Em dia' }
const tomSit: Record<SituacaoCartao, TomBadge> = { novo: 'rosa', vencido: 'roxo', em_dia: 'verde' }

export function IdiomaPage() {
  const { idiomaId } = useParams()
  const navegar = useNavigate()
  const [params, setParams] = useSearchParams()
  const aba = (['vocabulario', 'notas', 'progresso'] as const).find((a) => a === params.get('aba')) ?? 'vocabulario'
  const carregado = useIdioma(idiomaId)

  const [editandoIdioma, setEditandoIdioma] = useState(false)
  const [excluindoIdioma, setExcluindoIdioma] = useState(false)
  const [formPalavra, setFormPalavra] = useState<{ v?: Vocabulo } | null>(null)
  const [excluindoPalavra, setExcluindoPalavra] = useState<Vocabulo | null>(null)
  const [formNota, setFormNota] = useState<{ n?: Nota } | null>(null)
  const [excluindoNota, setExcluindoNota] = useState<Nota | null>(null)
  const [aberta, setAberta] = useState<string | null>(null)
  const [busca, setBusca] = useState('')
  const [fCategoria, setFCategoria] = useState('')
  const [fSituacao, setFSituacao] = useState('')
  const [fTipo, setFTipo] = useState('')
  const [inverso, setInverso] = useState(false)

  const vocabulos = carregado?.vocabulos
  const categorias = useMemo(() => [...new Set((vocabulos ?? []).map((v) => v.categoria).filter((c): c is string => Boolean(c)))].sort((a, b) => a.localeCompare(b, 'pt-BR')), [vocabulos])
  const filtradas = useMemo(() => {
    const termo = normalizarTexto(busca)
    return (vocabulos ?? [])
      .filter((v) => {
        if (termo && ![v.palavra, v.traducao, v.hanzi, v.pinyin, v.exemplo, v.categoria].some((t) => t && normalizarTexto(t).includes(termo))) return false
        if (fCategoria && v.categoria !== fCategoria) return false
        if (fSituacao && situacaoCartao(v.proximaRevisao) !== fSituacao) return false
        return true
      })
      .sort((a, b) => a.palavra.localeCompare(b.palavra, 'pt-BR'))
  }, [vocabulos, busca, fCategoria, fSituacao])

  if (!carregado) return null
  const idioma = carregado.registro
  if (!idioma) return <NotFoundPage />
  const mandarim = ehMandarim(idioma.codigo)
  const resumo = resumoVocabulos(carregado.vocabulos ?? [])
  const hoje = hojeISO()
  const semanas = minutosPorSemana(carregado.sessoes ?? [], 8, hoje)
  const minutosSemana = semanas[semanas.length - 1].minutos
  const notas = (carregado.notas ?? []).filter((n) => !fTipo || n.tipo === fTipo).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  const sentido = inverso ? '&sentido=inverso' : ''

  return (
    <div className="animate-entrada">
      <Breadcrumb itens={[{ rotulo: 'Idiomas', para: '/idiomas' }, { rotulo: idioma.nome }]} />
      <header className="mb-5 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-semibold tracking-tight text-roxo-900">{idioma.nome}</h1>
          <p className="mt-1 text-sm text-cinza-500">{resumo.total} {resumo.total === 1 ? 'palavra' : 'palavras'} · código {idioma.codigo}</p>
        </div>
        <RowMenu rotulo="Ações do idioma" acoes={[
          { rotulo: 'Editar', icone: Pencil, aoClicar: () => setEditandoIdioma(true) },
          { rotulo: 'Excluir', icone: Trash2, perigo: true, aoClicar: () => setExcluindoIdioma(true) },
        ]} />
      </header>

      <Tabs rotulo="Idioma" className="mb-4" valor={aba} aoMudar={(a) => setParams(a === 'vocabulario' ? {} : { aba: a })} abas={[
        { valor: 'vocabulario', rotulo: `Vocabulário (${resumo.total})` },
        { valor: 'notas', rotulo: `Notas (${carregado.notas?.length ?? 0})` },
        { valor: 'progresso', rotulo: 'Progresso' },
      ]} />

      {aba === 'vocabulario' && (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <Button onClick={() => setFormPalavra({})}><Plus size={18} aria-hidden /> Nova palavra</Button>
            {resumo.pendentes > 0 && <Link to={`/idiomas/${idioma.id}/estudar?${sentido.slice(1)}`} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-roxo-600 px-4 text-sm font-medium text-white shadow-suave hover:bg-roxo-700"><Play size={16} aria-hidden /> Estudar ({resumo.pendentes})</Link>}
            {resumo.total > 0 && <Link to={`/idiomas/${idioma.id}/estudar?modo=livre${sentido}`} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-lilas-100 px-4 text-sm font-medium text-roxo-700 hover:bg-lilas-200"><Shuffle size={16} aria-hidden /> Treino livre</Link>}
            {resumo.total > 0 && (
              <label className="flex min-h-11 items-center gap-2 text-sm text-roxo-900">
                <input type="checkbox" className="size-4 accent-roxo-600" checked={inverso} onChange={(e) => setInverso(e.target.checked)} /> Tradução → palavra
              </label>
            )}
          </div>
          {resumo.total === 0 ? (
            <EmptyState icone={Plus} titulo="Nenhuma palavra ainda" texto={mandarim ? 'Cadastre palavras com hanzi, pinyin, tom e radical.' : 'Cadastre palavras com tradução, pronúncia e exemplos.'} acao={<Button onClick={() => setFormPalavra({})}><Plus size={18} aria-hidden /> Nova palavra</Button>} />
          ) : (
            <>
              <div className="mb-3 grid grid-cols-2 gap-2 lg:grid-cols-3">
                <label className="relative col-span-2 lg:col-span-1">
                  <span className="sr-only">Pesquisar palavras</span>
                  <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-cinza-400" />
                  <Input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Palavra, tradução, pinyin…" className="pl-9" />
                </label>
                <Select aria-label="Filtrar por categoria" value={fCategoria} onChange={(e) => setFCategoria(e.target.value)}>
                  <option value="">Todas as categorias</option>
                  {categorias.map((c) => <option key={c} value={c}>{c}</option>)}
                </Select>
                <Select aria-label="Filtrar por situação" value={fSituacao} onChange={(e) => setFSituacao(e.target.value)}>
                  <option value="">Todas as situações</option><option value="novo">Novas</option><option value="vencido">Para revisar</option><option value="em_dia">Em dia</option>
                </Select>
              </div>
              <p className="mb-2 text-sm text-cinza-500" aria-live="polite">{filtradas.length} de {resumo.total} {resumo.total === 1 ? 'palavra' : 'palavras'}</p>
              <ul className="flex flex-col gap-3">
                {filtradas.map((v) => {
                  const s = situacaoCartao(v.proximaRevisao)
                  const expandida = aberta === v.id
                  return (
                    <li key={v.id} className="rounded-card border border-lilas-100 bg-white p-4 shadow-suave">
                      <div className="flex items-start gap-1">
                        <button type="button" onClick={() => setAberta(expandida ? null : v.id)} aria-expanded={expandida} className="min-w-0 flex-1 text-left">
                          {mandarim && v.hanzi && <p lang="zh" className="text-2xl text-roxo-900">{v.hanzi}</p>}
                          <p className={cn('text-roxo-900', mandarim && v.hanzi ? 'text-sm' : 'text-base font-medium')}>
                            {v.palavra}{mandarim && v.pinyin && <span className="ml-2 text-cinza-500">{v.pinyin}</span>}
                          </p>
                          <p className="text-sm text-cinza-600">{v.traducao}</p>
                          <div className="mt-2 flex flex-wrap items-center gap-1.5">
                            <Badge tom={tomSit[s]}>{rotuloSit[s]}</Badge>
                            {v.categoria && <Badge tom="cinza">{v.categoria}</Badge>}
                            {v.tom !== undefined && <Badge tom="lilas">Tom {v.tom}</Badge>}
                          </div>
                        </button>
                        <BotaoOuvir texto={v.hanzi || v.palavra} codigo={idioma.codigo} rotulo={`Ouvir ${v.palavra}`} />
                        <RowMenu rotulo={`Ações da palavra ${v.palavra}`} acoes={[
                          { rotulo: 'Editar', icone: Pencil, aoClicar: () => setFormPalavra({ v }) },
                          { rotulo: 'Excluir', icone: Trash2, perigo: true, aoClicar: () => setExcluindoPalavra(v) },
                        ]} />
                      </div>
                      {expandida ? (
                        <dl className="mt-3 grid gap-2 border-t border-lilas-100 pt-3 text-sm">
                          {v.pronuncia && <div><dt className="font-medium text-roxo-900">Pronúncia</dt><dd className="text-cinza-600">{v.pronuncia}</dd></div>}
                          {mandarim && v.tom !== undefined && <div><dt className="font-medium text-roxo-900">Tom</dt><dd className="text-cinza-600">{v.tom === 0 ? 'Neutro' : rotuloTom[v.tom]}</dd></div>}
                          {mandarim && v.radical && <div><dt className="font-medium text-roxo-900">Radical</dt><dd lang="zh" className="text-cinza-600">{v.radical}</dd></div>}
                          {v.exemplo && <div><dt className="font-medium text-roxo-900">Exemplo</dt><dd className="whitespace-pre-line text-cinza-600">{v.exemplo}</dd></div>}
                          {v.observacoes && <div><dt className="font-medium text-roxo-900">Observações</dt><dd className="whitespace-pre-line text-cinza-600">{v.observacoes}</dd></div>}
                          <p className="text-xs text-cinza-500">{v.ultimaRevisao ? `${v.repeticoes} acertos seguidos · intervalo de ${v.intervaloDias} ${v.intervaloDias === 1 ? 'dia' : 'dias'}` : 'Ainda não estudada.'}</p>
                        </dl>
                      ) : (v.pronuncia || v.exemplo || v.observacoes) && (
                        <button type="button" onClick={() => setAberta(v.id)} className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-roxo-600"><ChevronDown size={14} aria-hidden /> Ver detalhes</button>
                      )}
                    </li>
                  )
                })}
              </ul>
            </>
          )}
        </>
      )}

      {aba === 'notas' && (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <Button onClick={() => setFormNota({})}><Plus size={18} aria-hidden /> Nova nota</Button>
            <Select aria-label="Filtrar por tipo" value={fTipo} onChange={(e) => setFTipo(e.target.value)} className="w-auto">
              <option value="">Todos os tipos</option>
              {Object.entries(rotuloTipoNota).map(([k, r]) => <option key={k} value={k}>{r}</option>)}
            </Select>
          </div>
          {notas.length === 0 ? (
            <EmptyState icone={Plus} titulo="Nenhuma nota" texto="Guarde regras de gramática, exercícios e anotações deste idioma." />
          ) : (
            <ul className="flex flex-col gap-3">
              {notas.map((n) => (
                <li key={n.id} className="rounded-card border border-lilas-100 bg-white p-4 shadow-suave">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2"><Badge tom="lilas">{rotuloTipoNota[n.tipo]}</Badge><h3 className="font-medium text-roxo-900">{n.titulo}</h3></div>
                      {n.conteudo && <p className="mt-2 whitespace-pre-line text-sm text-cinza-600">{n.conteudo}</p>}
                    </div>
                    <RowMenu rotulo={`Ações da nota ${n.titulo}`} acoes={[
                      { rotulo: 'Editar', icone: Pencil, aoClicar: () => setFormNota({ n }) },
                      { rotulo: 'Excluir', icone: Trash2, perigo: true, aoClicar: () => setExcluindoNota(n) },
                    ]} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {aba === 'progresso' && (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard rotulo="Palavras" valor={String(resumo.total)} />
            <StatCard rotulo="Dominadas" valor={String(resumo.dominados)} detalhe="Revisão a cada 3 semanas ou mais" />
            <StatCard rotulo="Aprendendo" valor={String(resumo.aprendendo)} />
            <StatCard rotulo="Novas" valor={String(resumo.novos)} detalhe={`${resumo.vencidos} para revisar`} />
          </div>
          {resumo.total > 0 && (
            <Card>
              <div className="mb-1 flex justify-between text-sm"><span className="text-roxo-900">Palavras dominadas</span><span className="font-medium text-roxo-700">{Math.round((resumo.dominados / resumo.total) * 100)}%</span></div>
              <Progress valor={(resumo.dominados / resumo.total) * 100} rotulo="Palavras dominadas" />
            </Card>
          )}
          <Card>
            <h2 className="mb-1 font-semibold text-roxo-900">Tempo de estudo</h2>
            <p className="mb-3 text-sm text-cinza-500">Vem das sessões do Pomodoro ligadas a {idioma.nome}.</p>
            {idioma.metaSemanalMinutos ? (
              <div className="mb-4">
                <div className="mb-1 flex justify-between text-sm"><span className="text-roxo-900">Meta desta semana</span><span className="font-medium text-roxo-700">{minutosSemana} de {idioma.metaSemanalMinutos} min</span></div>
                <Progress valor={Math.min(100, (minutosSemana / idioma.metaSemanalMinutos) * 100)} rotulo="Meta semanal" />
              </div>
            ) : <p className="mb-4 text-sm text-cinza-500">Defina uma meta semanal em "Editar" no menu do idioma.</p>}
            <BarList rotulo="Minutos por semana" formatar={(v) => `${v} min`} itens={semanas.map((s) => ({ chave: s.inicio, rotulo: `Semana de ${s.inicio.slice(8)}/${s.inicio.slice(5, 7)}`, valor: s.minutos }))} />
            <p className="mt-3 text-sm text-cinza-600">Total registrado: <strong className="text-roxo-900">{formatarDuracao((carregado.sessoes ?? []).reduce((a, s) => a + s.duracaoSegundos, 0))}</strong>. <Link to="/pomodoro" className="font-medium text-roxo-600 underline">Abrir o Pomodoro</Link></p>
          </Card>
        </div>
      )}

      <IdiomaFormDialog aberto={editandoIdioma} aoFechar={() => setEditandoIdioma(false)} idioma={idioma} />
      <ConfirmDialog aberto={excluindoIdioma} titulo="Excluir idioma" mensagem={`"${idioma.nome}" será excluído com ${resumo.total} palavra(s), ${carregado.notas?.length ?? 0} nota(s) e os baralhos ligados a ele. As sessões de estudo continuam no histórico.`} rotuloConfirmar="Excluir" perigo aoConfirmar={async () => { await removerArvore('idioma', idioma.id); navegar('/idiomas') }} aoFechar={() => setExcluindoIdioma(false)} />
      <VocaboloFormDialog aberto={formPalavra !== null} aoFechar={() => setFormPalavra(null)} idioma={idioma} vocabulo={formPalavra?.v} categorias={categorias} />
      <ConfirmDialog aberto={excluindoPalavra !== null} titulo="Excluir palavra" mensagem={`"${excluindoPalavra?.palavra}" será excluída.`} rotuloConfirmar="Excluir" perigo aoConfirmar={() => repositorios.vocabulo.remover(excluindoPalavra!.id)} aoFechar={() => setExcluindoPalavra(null)} />
      <NotaFormDialog aberto={formNota !== null} aoFechar={() => setFormNota(null)} idiomaId={idioma.id} nota={formNota?.n} />
      <ConfirmDialog aberto={excluindoNota !== null} titulo="Excluir nota" mensagem={`"${excluindoNota?.titulo}" será excluída.`} rotuloConfirmar="Excluir" perigo aoConfirmar={() => repositorios.notaIdioma.remover(excluindoNota!.id)} aoFechar={() => setExcluindoNota(null)} />
    </div>
  )
}
