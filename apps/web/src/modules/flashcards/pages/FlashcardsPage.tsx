import { format } from 'date-fns'
import { ChevronDown, Copy, Layers, Pencil, Play, Plus, Search, Shuffle, Star, Trash2, List } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { PageHeader } from '@/components/PageHeader'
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
import type { RegistroLocal } from '@/database/types'
import { removerArvore, repositorios } from '@/repositories'
import { diasAte, rotuloPrazo } from '@/services/painel'
import { estaPendente, situacaoCartao, type SituacaoCartao } from '@/services/sm2'
import { cn } from '@/utils/cn'
import { hojeISO } from '@/utils/datas'
import { normalizarTexto } from '@/utils/texto'
import { BaralhoFormDialog } from '../BaralhoFormDialog'
import { CartaoFormDialog } from '../CartaoFormDialog'
import { useDadosFlashcards } from '../hooks'

type Cartao = RegistroLocal<'flashcard'>
type Baralho = RegistroLocal<'baralho'>

const rotuloSituacao: Record<SituacaoCartao, string> = { novo: 'Novo', vencido: 'Para revisar', em_dia: 'Em dia' }
const tomSituacao: Record<SituacaoCartao, TomBadge> = { novo: 'rosa', vencido: 'roxo', em_dia: 'verde' }
const rotuloDificuldade = { facil: 'Fácil', media: 'Média', dificil: 'Difícil' }

const unicos = (pares: Array<[string, string] | undefined>) =>
  [...new Map(pares.filter((p): p is [string, string] => Boolean(p))).entries()].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'))

export function FlashcardsPage() {
  const dados = useDadosFlashcards()
  const navegar = useNavigate()
  const [aba, setAba] = useState<'baralhos' | 'cartoes'>('baralhos')
  const [formBaralho, setFormBaralho] = useState<{ baralho?: Baralho } | null>(null)
  const [formCartao, setFormCartao] = useState<{ cartao?: Cartao; baralhoId?: string } | null>(null)
  const [excluirBaralho, setExcluirBaralho] = useState<Baralho | null>(null)
  const [excluirCartao, setExcluirCartao] = useState<Cartao | null>(null)
  const [aberto, setAberto] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)

  const [busca, setBusca] = useState('')
  const [fBaralho, setFBaralho] = useState('')
  const [fConcurso, setFConcurso] = useState('')
  const [fDisc, setFDisc] = useState('')
  const [fAssunto, setFAssunto] = useState('')
  const [fBanca, setFBanca] = useState('')
  const [fCurso, setFCurso] = useState('')
  const [fIdioma, setFIdioma] = useState('')
  const [fSituacao, setFSituacao] = useState('')
  const [fDificuldade, setFDificuldade] = useState('')
  const [soFavoritos, setSoFavoritos] = useState(false)

  const agora = new Date()
  const hoje = hojeISO()

  const nomeDisc = (c: Cartao) => (c.disciplinaId ? dados?.nomeDisciplina.get(c.disciplinaId) : undefined)
  const nomeAss = (c: Cartao) => (c.topicoId ? dados?.nomeTopico.get(c.topicoId) : undefined)

  const porBaralho = useMemo(() => {
    const mapa = new Map<string, { total: number; novos: number; vencidos: number }>()
    for (const c of dados?.cartoes ?? []) {
      const m = mapa.get(c.baralhoId) ?? { total: 0, novos: 0, vencidos: 0 }
      m.total += 1
      const s = situacaoCartao(c.proximaRevisao)
      if (s === 'novo') m.novos += 1
      if (s === 'vencido') m.vencidos += 1
      mapa.set(c.baralhoId, m)
    }
    return mapa
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dados?.cartoes])

  const opcoesFiltro = useMemo(() => {
    const cartoes = dados?.cartoes ?? []
    return {
      disciplinas: unicos(cartoes.map((c) => { const n = nomeDisc(c); return n ? [normalizarTexto(n), n] : undefined })),
      assuntos: unicos(cartoes.map((c) => { const n = nomeAss(c); return n ? [normalizarTexto(n), n] : undefined })),
      bancas: unicos(cartoes.map((c) => (c.banca ? [normalizarTexto(c.banca), c.banca] : undefined))),
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dados])

  const filtrados = useMemo(() => {
    if (!dados) return []
    const termo = normalizarTexto(busca)
    const baralhoDe = new Map(dados.baralhos.map((b) => [b.id, b]))
    return dados.cartoes
      .filter((c) => {
        const b = baralhoDe.get(c.baralhoId)
        if (termo && ![c.frente, c.verso, c.explicacao, ...c.tags].some((v) => v && normalizarTexto(v).includes(termo))) return false
        if (fBaralho && c.baralhoId !== fBaralho) return false
        if (fConcurso && c.concursoId !== fConcurso) return false
        if (fDisc && normalizarTexto(nomeDisc(c) ?? '') !== fDisc) return false
        if (fAssunto && normalizarTexto(nomeAss(c) ?? '') !== fAssunto) return false
        if (fBanca && normalizarTexto(c.banca ?? '') !== fBanca) return false
        if (fCurso && b?.cursoId !== fCurso) return false
        if (fIdioma && b?.idiomaId !== fIdioma) return false
        if (fSituacao && situacaoCartao(c.proximaRevisao) !== fSituacao) return false
        if (fDificuldade && c.dificuldade !== fDificuldade) return false
        if (soFavoritos && !c.favorito) return false
        return true
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dados, busca, fBaralho, fConcurso, fDisc, fAssunto, fBanca, fCurso, fIdioma, fSituacao, fDificuldade, soFavoritos])

  if (!dados) return null

  const temFiltro = Boolean(busca || fBaralho || fConcurso || fDisc || fAssunto || fBanca || fCurso || fIdioma || fSituacao || fDificuldade || soFavoritos)
  const limpar = () => { setBusca(''); setFBaralho(''); setFConcurso(''); setFDisc(''); setFAssunto(''); setFBanca(''); setFCurso(''); setFIdioma(''); setFSituacao(''); setFDificuldade(''); setSoFavoritos(false) }

  const total = dados.cartoes.length
  const pendentes = dados.cartoes.filter((c) => estaPendente(c.proximaRevisao, agora)).length
  const novos = dados.cartoes.filter((c) => !c.proximaRevisao).length
  const favoritos = dados.cartoes.filter((c) => c.favorito).length

  const duplicar = async (c: Cartao) => {
    await repositorios.flashcard.criar({
      baralhoId: c.baralhoId, concursoId: c.concursoId, disciplinaId: c.disciplinaId, topicoId: c.topicoId,
      banca: c.banca, frente: c.frente, verso: c.verso, explicacao: c.explicacao, tags: c.tags,
      dificuldade: c.dificuldade, favorito: c.favorito,
    })
    setAviso('Flashcard duplicado como novo, sem o histórico de revisões.')
  }
  const favoritar = (c: Cartao) => void repositorios.flashcard.atualizar(c.id, { favorito: !c.favorito })

  const vinculo = (b: Baralho) =>
    b.concursoId ? `Concurso: ${dados.nomeConcurso.get(b.concursoId) ?? '—'}`
      : b.cursoId ? `Curso: ${dados.cursos.find((c) => c.id === b.cursoId)?.nome ?? '—'}`
        : b.idiomaId ? `Idioma: ${dados.idiomas.find((i) => i.id === b.idiomaId)?.nome ?? '—'}`
          : null

  return (
    <div className="animate-entrada">
      <PageHeader
        titulo="Flashcards"
        descricao="Revisão com repetição espaçada (SM-2)."
        acoes={
          <div className="flex flex-wrap gap-2">
            <Button variante="suave" onClick={() => setFormBaralho({})}><Plus size={18} aria-hidden /> Novo baralho</Button>
            <Button onClick={() => setFormCartao({})} disabled={!dados.baralhos.length}><Plus size={18} aria-hidden /> Novo flashcard</Button>
          </div>
        }
      />

      {total > 0 && (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard rotulo="Flashcards" valor={String(total)} detalhe={`${dados.baralhos.length} ${dados.baralhos.length === 1 ? 'baralho' : 'baralhos'}`} />
            <StatCard rotulo="Para estudar hoje" valor={String(pendentes)} detalhe="Novos e vencidos" />
            <StatCard rotulo="Novos" valor={String(novos)} detalhe="Ainda não estudados" />
            <StatCard rotulo="Favoritos" valor={String(favoritos)} />
          </div>
          <div className="mb-6 flex flex-wrap items-center gap-3 rounded-card bg-gradient-to-br from-rosa-50 to-lilas-100 p-4">
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-roxo-900">{pendentes ? `${pendentes} ${pendentes === 1 ? 'cartão espera' : 'cartões esperam'} por você` : 'Tudo em dia por hoje'}</p>
              <p className="text-sm text-cinza-600">{pendentes ? 'Estude agora: o agendamento se ajusta ao que você acerta ou erra.' : 'Você ainda pode fazer um treino livre, que não altera o agendamento.'}</p>
            </div>
            {pendentes > 0
              ? <Link to="/flashcards/estudar" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-roxo-600 px-4 text-sm font-medium text-white shadow-suave hover:bg-roxo-700"><Play size={18} aria-hidden /> Estudar agora</Link>
              : <Link to="/flashcards/estudar?modo=livre" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-white px-4 text-sm font-medium text-roxo-700 shadow-suave hover:bg-lilas-50"><Shuffle size={18} aria-hidden /> Treino livre</Link>}
          </div>
        </>
      )}

      {dados.baralhos.length === 0 ? (
        <EmptyState
          icone={Layers}
          titulo="Nenhum baralho ainda"
          texto="Crie um baralho e adicione flashcards. Os cartões criados a partir do caderno de erros também aparecem aqui."
          acao={<Button onClick={() => setFormBaralho({})}><Plus size={18} aria-hidden /> Criar baralho</Button>}
        />
      ) : (
        <>
          <Tabs rotulo="Flashcards" className="mb-4" valor={aba} aoMudar={setAba} abas={[{ valor: 'baralhos', rotulo: `Baralhos (${dados.baralhos.length})` }, { valor: 'cartoes', rotulo: `Cartões (${total})` }]} />

          {aba === 'baralhos' && (
            <ul className="grid gap-3 lg:grid-cols-2">
              {dados.baralhos.map((b) => {
                const n = porBaralho.get(b.id) ?? { total: 0, novos: 0, vencidos: 0 }
                const v = vinculo(b)
                return (
                  <li key={b.id}>
                    <Card className="h-full">
                      <div className="flex items-start gap-2">
                        <div className="min-w-0 flex-1">
                          <h2 className="truncate font-semibold text-roxo-900">{b.nome}</h2>
                          {v && <p className="truncate text-xs text-cinza-500">{v}</p>}
                        </div>
                        <RowMenu rotulo={`Ações do baralho ${b.nome}`} acoes={[
                          { rotulo: 'Adicionar flashcard', icone: Plus, aoClicar: () => setFormCartao({ baralhoId: b.id }) },
                          { rotulo: 'Ver cartões', icone: List, aoClicar: () => { limpar(); setFBaralho(b.id); setAba('cartoes') } },
                          { rotulo: 'Treino livre', icone: Shuffle, desabilitada: n.total === 0, aoClicar: () => navegar(`/flashcards/estudar?baralho=${b.id}&modo=livre`) },
                          { rotulo: 'Editar', icone: Pencil, aoClicar: () => setFormBaralho({ baralho: b }) },
                          { rotulo: 'Excluir', icone: Trash2, perigo: true, aoClicar: () => setExcluirBaralho(b) },
                        ]} />
                      </div>
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        <Badge tom="cinza">{n.total} {n.total === 1 ? 'cartão' : 'cartões'}</Badge>
                        {n.vencidos > 0 && <Badge tom="roxo">{n.vencidos} para revisar</Badge>}
                        {n.novos > 0 && <Badge tom="rosa">{n.novos} {n.novos === 1 ? 'novo' : 'novos'}</Badge>}
                      </div>
                      <div className="mt-4 flex flex-wrap gap-2">
                        {n.vencidos + n.novos > 0 ? (
                          <Link to={`/flashcards/estudar?baralho=${b.id}`} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-roxo-600 px-4 text-sm font-medium text-white shadow-suave hover:bg-roxo-700"><Play size={16} aria-hidden /> Estudar</Link>
                        ) : (
                          <span className="inline-flex min-h-11 items-center text-sm text-cinza-500">{n.total ? 'Nada para hoje' : 'Sem cartões'}</span>
                        )}
                        <Button variante="suave" onClick={() => setFormCartao({ baralhoId: b.id })}><Plus size={16} aria-hidden /> Cartão</Button>
                      </div>
                    </Card>
                  </li>
                )
              })}
            </ul>
          )}

          {aba === 'cartoes' && (
            total === 0 ? (
              <EmptyState icone={Layers} titulo="Nenhum flashcard ainda" texto="Adicione o primeiro cartão a um baralho." acao={<Button onClick={() => setFormCartao({})}><Plus size={18} aria-hidden /> Novo flashcard</Button>} />
            ) : (
              <>
                <div className="mb-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
                  <label className="relative col-span-2 lg:col-span-4">
                    <span className="sr-only">Pesquisar flashcards</span>
                    <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-cinza-400" />
                    <Input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Pesquisar na frente, no verso, nas tags…" className="pl-9" />
                  </label>
                  <Select aria-label="Filtrar por baralho" value={fBaralho} onChange={(e) => setFBaralho(e.target.value)}>
                    <option value="">Todos os baralhos</option>
                    {dados.baralhos.map((b) => <option key={b.id} value={b.id}>{b.nome}</option>)}
                  </Select>
                  <Select aria-label="Filtrar por concurso" value={fConcurso} onChange={(e) => setFConcurso(e.target.value)}>
                    <option value="">Todos os concursos</option>
                    {dados.concursos.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                  </Select>
                  <Select aria-label="Filtrar por disciplina" value={fDisc} onChange={(e) => setFDisc(e.target.value)}>
                    <option value="">Todas as disciplinas</option>
                    {opcoesFiltro.disciplinas.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
                  </Select>
                  <Select aria-label="Filtrar por assunto" value={fAssunto} onChange={(e) => setFAssunto(e.target.value)}>
                    <option value="">Todos os assuntos</option>
                    {opcoesFiltro.assuntos.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
                  </Select>
                  <Select aria-label="Filtrar por banca" value={fBanca} onChange={(e) => setFBanca(e.target.value)}>
                    <option value="">Todas as bancas</option>
                    {opcoesFiltro.bancas.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
                  </Select>
                  {dados.cursos.length > 0 && (
                    <Select aria-label="Filtrar por curso" value={fCurso} onChange={(e) => setFCurso(e.target.value)}>
                      <option value="">Todos os cursos</option>
                      {dados.cursos.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                    </Select>
                  )}
                  {dados.idiomas.length > 0 && (
                    <Select aria-label="Filtrar por idioma" value={fIdioma} onChange={(e) => setFIdioma(e.target.value)}>
                      <option value="">Todos os idiomas</option>
                      {dados.idiomas.map((i) => <option key={i.id} value={i.id}>{i.nome}</option>)}
                    </Select>
                  )}
                  <Select aria-label="Filtrar por situação" value={fSituacao} onChange={(e) => setFSituacao(e.target.value)}>
                    <option value="">Todas as situações</option>
                    <option value="novo">Novos</option><option value="vencido">Para revisar</option><option value="em_dia">Em dia</option>
                  </Select>
                  <Select aria-label="Filtrar por dificuldade" value={fDificuldade} onChange={(e) => setFDificuldade(e.target.value)}>
                    <option value="">Qualquer dificuldade</option>
                    <option value="facil">Fácil</option><option value="media">Média</option><option value="dificil">Difícil</option>
                  </Select>
                  <label className="flex min-h-11 items-center gap-2 text-sm text-roxo-900">
                    <input type="checkbox" className="size-4 accent-roxo-600" checked={soFavoritos} onChange={(e) => setSoFavoritos(e.target.checked)} /> Só favoritos
                  </label>
                </div>
                <p className="mb-2 text-sm text-cinza-500" aria-live="polite">
                  {filtrados.length} de {total} {total === 1 ? 'cartão' : 'cartões'}
                  {temFiltro && <button type="button" className="ml-2 font-medium text-roxo-600 underline" onClick={limpar}>Limpar filtros</button>}
                </p>
                <ul className="flex flex-col gap-3">
                  {filtrados.map((c) => {
                    const expandido = aberto === c.id
                    const s = situacaoCartao(c.proximaRevisao, agora)
                    const caminho = [nomeDisc(c), nomeAss(c)].filter(Boolean).join(' › ')
                    const prazo = c.proximaRevisao && s === 'em_dia' ? rotuloPrazo(diasAte(format(new Date(c.proximaRevisao), 'yyyy-MM-dd'), hoje)) : null
                    return (
                      <li key={c.id} className="rounded-card border border-lilas-100 bg-white p-4 shadow-suave">
                        <div className="flex items-start gap-1">
                          <button type="button" onClick={() => setAberto(expandido ? null : c.id)} aria-expanded={expandido} className="min-w-0 flex-1 text-left">
                            <p className={cn('whitespace-pre-line text-sm text-roxo-900', !expandido && 'line-clamp-2')}>{c.frente}</p>
                            <div className="mt-2 flex flex-wrap items-center gap-1.5">
                              <Badge tom={tomSituacao[s]}>{rotuloSituacao[s]}{prazo ? ` · ${prazo}` : ''}</Badge>
                              <Badge tom="cinza">{dados.nomeBaralho.get(c.baralhoId) ?? 'Baralho'}</Badge>
                              {caminho && <span className="text-xs text-cinza-500">{caminho}</span>}
                            </div>
                          </button>
                          <button type="button" onClick={() => favoritar(c)} aria-pressed={c.favorito} aria-label={c.favorito ? 'Remover dos favoritos' : 'Marcar como favorito'} className="grid size-10 shrink-0 place-items-center rounded-xl text-cinza-400 hover:bg-lilas-50">
                            <Star size={18} aria-hidden className={cn(c.favorito && 'fill-rosa-300 text-rosa-400')} />
                          </button>
                          <RowMenu rotulo="Ações do flashcard" acoes={[
                            { rotulo: 'Editar', icone: Pencil, aoClicar: () => setFormCartao({ cartao: c }) },
                            { rotulo: 'Duplicar', icone: Copy, aoClicar: () => void duplicar(c) },
                            { rotulo: 'Excluir', icone: Trash2, perigo: true, aoClicar: () => setExcluirCartao(c) },
                          ]} />
                        </div>
                        {expandido ? (
                          <div className="mt-3 flex flex-col gap-3 border-t border-lilas-100 pt-3 text-sm">
                            <div><p className="font-medium text-roxo-900">Verso</p><p className="whitespace-pre-line text-cinza-600">{c.verso}</p></div>
                            {c.explicacao && <div><p className="font-medium text-roxo-900">Explicação</p><p className="whitespace-pre-line text-cinza-600">{c.explicacao}</p></div>}
                            <div className="flex flex-wrap gap-1.5">
                              <Badge tom="cinza">{rotuloDificuldade[c.dificuldade]}</Badge>
                              {c.banca && <Badge tom="cinza">{c.banca}</Badge>}
                              {c.tags.map((t) => <Badge key={t} tom="lilas">#{t}</Badge>)}
                              {c.origemErroId && <Badge tom="rosa">Veio do caderno de erros</Badge>}
                            </div>
                            <p className="text-xs text-cinza-500">
                              {c.ultimaRevisao ? `${c.repeticoes} ${c.repeticoes === 1 ? 'acerto seguido' : 'acertos seguidos'} · intervalo de ${c.intervaloDias} ${c.intervaloDias === 1 ? 'dia' : 'dias'} · facilidade ${String(c.facilidade).replace('.', ',')}` : 'Ainda não estudado.'}
                            </p>
                          </div>
                        ) : (
                          <button type="button" onClick={() => setAberto(c.id)} className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-roxo-600">
                            <ChevronDown size={14} aria-hidden /> Ver verso
                          </button>
                        )}
                      </li>
                    )
                  })}
                </ul>
              </>
            )
          )}
        </>
      )}

      <BaralhoFormDialog aberto={formBaralho !== null} aoFechar={() => setFormBaralho(null)} dados={dados} baralho={formBaralho?.baralho} />
      <CartaoFormDialog aberto={formCartao !== null} aoFechar={() => setFormCartao(null)} dados={dados} cartao={formCartao?.cartao} baralhoInicial={formCartao?.baralhoId} />
      <ConfirmDialog
        aberto={excluirBaralho !== null}
        titulo="Excluir baralho"
        mensagem={`O baralho "${excluirBaralho?.nome}" será excluído junto com ${porBaralho.get(excluirBaralho?.id ?? '')?.total ?? 0} flashcard(s) e o histórico de revisões deles.`}
        rotuloConfirmar="Excluir"
        perigo
        aoConfirmar={() => removerArvore('baralho', excluirBaralho!.id)}
        aoFechar={() => setExcluirBaralho(null)}
      />
      <ConfirmDialog
        aberto={excluirCartao !== null}
        titulo="Excluir flashcard"
        mensagem="O flashcard e o histórico de revisões dele serão excluídos."
        rotuloConfirmar="Excluir"
        perigo
        aoConfirmar={() => removerArvore('flashcard', excluirCartao!.id)}
        aoFechar={() => setExcluirCartao(null)}
      />
      <Aviso mensagem={aviso} aoFechar={() => setAviso(null)} />
    </div>
  )
}
