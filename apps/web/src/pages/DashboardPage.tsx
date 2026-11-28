import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { CalendarClock, GraduationCap, Languages, Layers, NotebookPen } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { itensMenu } from '@/app/navigation'
import { Badge } from '@/components/ui/Badge'
import { Card } from '@/components/ui/Card'
import { Progress } from '@/components/ui/Progress'
import { StatCard } from '@/components/ui/StatCard'
import { useResumoConcursos } from '@/modules/concursos/hooks'
import { rotuloSituacao } from '@/modules/concursos/rotulos'
import { formatarTaxa } from '@/services/desempenho'
import { diasAte, formatarDuracao, rotuloPrazo } from '@/services/painel'
import { formatarPercentual } from '@/services/progresso'
import { saudacao } from '@/utils/greeting'
import { usePainel, type Painel } from './usePainel'

function metasDoPainel(p: Painel) {
  const horas = (seg: number) => seg / 3600
  const feitos: Record<string, { rotulo: string; feito: number; unidade: 'h' | '' }> = {
    horas_dia: { rotulo: 'Horas hoje', feito: horas(p.sessoes.hoje), unidade: 'h' },
    horas_semana: { rotulo: 'Horas na semana', feito: horas(p.sessoes.semana), unidade: 'h' },
    questoes_dia: { rotulo: 'Questões hoje', feito: p.questoesHoje.questoes, unidade: '' },
    revisoes_dia: { rotulo: 'Revisões hoje', feito: p.revisoesHoje, unidade: '' },
  }
  const fmt = (n: number, u: string) => `${String(Math.round(n * 10) / 10).replace('.', ',')}${u ? ` ${u}` : ''}`
  return p.metas.filter((m) => feitos[m.tipo]).map((m) => {
    const f = feitos[m.tipo]
    return { tipo: m.tipo, rotulo: f.rotulo, texto: `${fmt(f.feito, f.unidade)} de ${fmt(m.valor, f.unidade)}`, percentual: Math.min(100, (f.feito / m.valor) * 100) }
  })
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`

export function DashboardPage() {
  const [agora, setAgora] = useState(() => new Date())
  const resumo = useResumoConcursos()

  useEffect(() => {
    const id = window.setInterval(() => setAgora(new Date()), 30_000)
    return () => window.clearInterval(id)
  }, [])

  const atalhos = itensMenu.filter((i) => i.caminho !== '/' && i.caminho !== '/configuracoes')
  const painel = usePainel(format(agora, 'yyyy-MM-dd'))
  const cabecalho = (
    <header className="mb-6">
      <p className="text-sm text-cinza-500 first-letter:uppercase">
        {format(agora, "EEEE, d 'de' MMMM 'de' yyyy", { locale: ptBR })} · {format(agora, 'HH:mm')}
      </p>
      <h1 className="mt-1 text-3xl font-semibold tracking-tight text-roxo-900">{saudacao(agora)}{painel?.nome ? `, ${painel.nome}` : ''}!</h1>
    </header>
  )
  if (!painel) return <div className="animate-entrada">{cabecalho}</div>

  const ativos = painel.concursos
    .filter((c) => !c.arquivado && c.situacao !== 'concluido')
    .sort((a, b) => (a.dataProva ?? '9999').localeCompare(b.dataProva ?? '9999') || a.nome.localeCompare(b.nome, 'pt-BR'))
  const nomeConcurso = new Map(painel.concursos.map((c) => [c.id, c.nome]))
  const { questoesSemana: qs, sessoes, sequencia, cartoes } = painel

  return (
    <div className="animate-entrada">
      {cabecalho}

      {!painel.temAlgumDado && (
        <Card className="mb-6 border-transparent bg-gradient-to-br from-rosa-50 to-lilas-100">
          <h2 className="font-semibold text-roxo-900">Seu painel de estudos</h2>
          <p className="mt-1 text-sm text-cinza-600">
            Ainda não há nada registrado. Comece{' '}
            <Link to="/concursos" className="font-medium text-roxo-600 underline">cadastrando um concurso</Link>: horas, revisões,
            taxa de acertos e sequência de dias aparecem aqui conforme você registra seus estudos. Nenhum número é mostrado
            antes de existir um registro real.
          </p>
        </Card>
      )}

      <section aria-label="Resumo" className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Link to={cartoes.pendentes ? '/flashcards/estudar' : '/flashcards'} className="rounded-card focus-visible:outline-2 focus-visible:outline-roxo-500">
          <StatCard
            className="h-full transition hover:border-lilas-300"
            rotulo="Revisões para hoje"
            valor={cartoes.total ? String(cartoes.pendentes) : '—'}
            detalhe={cartoes.total ? (cartoes.pendentes ? 'Flashcards novos e vencidos' : 'Tudo em dia') : 'Nenhum flashcard ainda'}
          />
        </Link>
        <Link to="/questoes" className="rounded-card focus-visible:outline-2 focus-visible:outline-roxo-500">
          <StatCard
            className="h-full transition hover:border-lilas-300"
            rotulo="Questões na semana"
            valor={qs.questoes ? String(qs.questoes) : '—'}
            detalhe={qs.questoes ? `Acerto: ${formatarTaxa(qs.taxaAcerto)}` : 'Nenhuma questão registrada'}
          />
        </Link>
        <StatCard
          rotulo="Sequência de estudos"
          valor={sequencia.melhor ? plural(sequencia.atual, 'dia', 'dias') : '—'}
          detalhe={sequencia.melhor ? `Melhor: ${plural(sequencia.melhor, 'dia', 'dias')}` : 'Sem atividade registrada'}
        />
        <StatCard
          rotulo="Tempo de estudo hoje"
          valor={sessoes.quantidade ? formatarDuracao(sessoes.hoje) : '—'}
          detalhe={sessoes.quantidade ? `Na semana: ${formatarDuracao(sessoes.semana)}` : 'Sem sessões registradas'}
        />
      </section>
      <p className="-mt-3 mb-6 text-xs text-cinza-500">
        A sequência conta dias seguidos com revisão de flashcards, questões registradas ou sessão de estudo. O tempo de estudo
        vem das sessões registradas.
      </p>

      {painel.metas.length > 0 && (
        <Card className="mb-6">
          <h2 className="mb-3 font-semibold text-roxo-900">Metas</h2>
          <ul className="grid gap-4 sm:grid-cols-2">
            {metasDoPainel(painel).map((m) => (
              <li key={m.tipo}>
                <div className="mb-1 flex justify-between gap-2 text-sm"><span className="text-roxo-900">{m.rotulo}</span><span className="font-medium text-roxo-700">{m.texto}</span></div>
                <Progress valor={m.percentual} rotulo={`Meta: ${m.rotulo}`} />
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="mb-6 grid gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="mb-3 flex items-center gap-2 font-semibold text-roxo-900"><CalendarClock size={18} aria-hidden /> Para hoje</h2>
          <ul className="flex flex-col gap-2 text-sm">
            {painel.aulasHoje.map((a) => (
              <li key={a.id} className="flex items-start gap-2 rounded-xl bg-lilas-50 px-3 py-2">
                <GraduationCap size={16} aria-hidden className="mt-0.5 shrink-0 text-roxo-600" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-roxo-900">{a.titulo}</span>
                  <span className="text-xs text-cinza-500">{nomeConcurso.get(a.concursoId) ?? 'Concurso'}</span>
                </span>
                <Link to={`/concursos/${a.concursoId}?aba=cronogramas`} className="shrink-0 py-1 text-xs font-medium text-roxo-600 underline">Abrir</Link>
              </li>
            ))}
            {cartoes.pendentes > 0 && (
              <li><Link to="/flashcards/estudar" className="flex items-center gap-2 rounded-xl bg-lilas-50 px-3 py-2 text-roxo-900 hover:bg-lilas-100"><Layers size={16} aria-hidden className="text-roxo-600" /> {plural(cartoes.pendentes, 'flashcard para estudar', 'flashcards para estudar')}</Link></li>
            )}
            {painel.vocabulosPendentes > 0 && (
              <li><Link to="/idiomas" className="flex items-center gap-2 rounded-xl bg-lilas-50 px-3 py-2 text-roxo-900 hover:bg-lilas-100"><Languages size={16} aria-hidden className="text-roxo-600" /> {plural(painel.vocabulosPendentes, 'palavra para estudar', 'palavras para estudar')}</Link></li>
            )}
            {painel.prazosAtividades.map(({ a, situacao, curso }) => (
              <li key={a.id}><Link to={`/faculdade/${a.cursoId}`} className="flex items-center gap-2 rounded-xl bg-lilas-50 px-3 py-2 text-roxo-900 hover:bg-lilas-100"><GraduationCap size={16} aria-hidden className="shrink-0 text-roxo-600" /><span className="min-w-0 flex-1 truncate">{a.titulo} <span className="text-xs text-cinza-500">· {curso}</span></span><Badge tom={situacao === 'atrasado' ? 'rosa' : situacao === 'hoje' ? 'roxo' : 'lilas'}>{situacao === 'atrasado' ? 'Atrasado' : situacao === 'hoje' ? 'Hoje' : 'Em breve'}</Badge></Link></li>
            ))}
            {painel.errosPendentes > 0 && (
              <li><Link to="/erros" className="flex items-center gap-2 rounded-xl bg-lilas-50 px-3 py-2 text-roxo-900 hover:bg-lilas-100"><NotebookPen size={16} aria-hidden className="text-roxo-600" /> {plural(painel.errosPendentes, 'erro pendente de revisão', 'erros pendentes de revisão')}</Link></li>
            )}
            {!painel.aulasHoje.length && !cartoes.pendentes && !painel.errosPendentes && !painel.vocabulosPendentes && !painel.prazosAtividades.length && (
              <li className="py-2 text-cinza-500">Nada pendente para hoje. Aulas com data prevista de hoje, flashcards e palavras vencidos, prazos de atividades e erros por revisar aparecem aqui.</li>
            )}
          </ul>
          {painel.revisoesHoje > 0 && <p className="mt-3 text-xs text-cinza-500">Hoje você já fez {plural(painel.revisoesHoje, 'revisão', 'revisões')} de flashcards.</p>}
        </Card>

        <Card>
          <h2 className="mb-3 font-semibold text-roxo-900">Questões</h2>
          {painel.questoesTotal.questoes ? (
            <dl className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-lilas-50 p-3"><dt className="text-xs text-cinza-500">Hoje</dt><dd className="text-xl font-semibold text-roxo-900">{painel.questoesHoje.questoes}</dd></div>
              <div className="rounded-xl bg-lilas-50 p-3"><dt className="text-xs text-cinza-500">Semana</dt><dd className="text-xl font-semibold text-roxo-900">{qs.questoes}</dd></div>
              <div className="rounded-xl bg-lilas-50 p-3"><dt className="text-xs text-cinza-500">Total</dt><dd className="text-xl font-semibold text-roxo-900">{painel.questoesTotal.questoes}</dd></div>
            </dl>
          ) : (
            <p className="text-sm text-cinza-500">Nenhuma questão registrada ainda.</p>
          )}
          {painel.questoesTotal.questoes > 0 && (
            <p className="mt-3 text-sm text-cinza-600">Taxa de acerto geral: <strong className="text-roxo-900">{formatarTaxa(painel.questoesTotal.taxaAcerto)}</strong>{painel.totalErros > 0 && <> · {plural(painel.totalErros, 'erro no caderno', 'erros no caderno')}</>}</p>
          )}
        </Card>
      </div>

      <section aria-label="Concursos em andamento" className="mb-8">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-cinza-500">Concursos em andamento</h2>
        {ativos.length === 0 ? (
          <p className="text-sm text-cinza-500">Nenhum concurso ativo. <Link to="/concursos" className="font-medium text-roxo-600 underline">Ir para Concursos</Link></p>
        ) : (
          <ul className="grid gap-3 lg:grid-cols-2">
            {ativos.map((c) => {
              const r = resumo?.get(c.id)
              const dias = c.dataProva ? diasAte(c.dataProva, painel.hoje) : null
              return (
                <li key={c.id}>
                  <Link to={`/concursos/${c.id}`} className="block rounded-card border border-lilas-100 bg-white p-4 shadow-suave transition hover:-translate-y-0.5 hover:border-lilas-300">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-roxo-900">{c.nome}</p>
                        <p className="truncate text-xs text-cinza-500">{[c.cargo, c.banca].filter(Boolean).join(' · ') || c.instituicao}</p>
                      </div>
                      <Badge tom="lilas">{rotuloSituacao[c.situacao]}</Badge>
                    </div>
                    {r && r.editaisComConteudo > 0 ? (
                      <div className="mt-3">
                        <div className="mb-1 flex justify-between text-xs text-cinza-600"><span>Edital estudado</span><span className="font-medium text-roxo-700">{formatarPercentual(r.percentual)}</span></div>
                        <Progress valor={r.percentual} rotulo={`Progresso de ${c.nome}`} />
                      </div>
                    ) : (
                      <p className="mt-3 text-xs text-cinza-500">Cadastre os assuntos do edital para acompanhar o progresso.</p>
                    )}
                    {dias !== null && dias >= 0 && <p className="mt-2 text-xs text-cinza-600">Prova {rotuloPrazo(dias)}</p>}
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-cinza-500">Acesso rápido</h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {atalhos.map(({ caminho, rotulo, icone: Icone }) => (
          <Link
            key={caminho}
            to={caminho}
            className="group rounded-card border border-lilas-100 bg-white p-4 shadow-suave transition hover:-translate-y-0.5 hover:border-lilas-300"
          >
            <span className="mb-3 grid size-10 place-items-center rounded-xl bg-lilas-100 text-roxo-600 group-hover:bg-rosa-100">
              <Icone size={20} aria-hidden />
            </span>
            <span className="text-sm font-medium text-roxo-900">{rotulo}</span>
          </Link>
        ))}
      </div>
    </div>
  )
}
