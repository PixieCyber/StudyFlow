import { Download } from 'lucide-react'
import { useMemo, useState } from 'react'
import { BarList } from '@/components/charts/BarList'
import { LinhaEvolucao } from '@/components/charts/LinhaEvolucao'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Select } from '@/components/ui/Field'
import { StatCard } from '@/components/ui/StatCard'
import { desempenhoPor, evolucaoSemanal, formatarTaxa, resumir } from '@/services/desempenho'
import { rotuloMotivo, type Motivo } from '@/services/erros'
import { formatarNota, mediaDe } from '@/services/faculdade'
import { resumoVocabulos } from '@/services/idiomas'
import { diaLocal, formatarDuracao } from '@/services/painel'
import { nomeArquivo, montarCsv } from '@/services/backup'
import { estaPendente } from '@/services/sm2'
import { dentro, intervaloDoPeriodo, mediaPorDiaEstudado, resumoDiario, resumoRevisoes, rotuloCategoriaSessao, rotuloPeriodo, segundosPorCategoria, segundosPorSemana, type PeriodoRelatorio } from '@/services/relatorios'
import { baixarArquivo } from '@/utils/download'
import { hojeISO } from '@/utils/datas'
import { useDadosRelatorio } from './hooks'

const rotuloNota = { errei: 'Errei', dificil: 'Difícil', bom: 'Bom', facil: 'Fácil' } as const
const semanaRotulo = (s: string) => `Semana de ${s.slice(8)}/${s.slice(5, 7)}`

export function RelatoriosPage() {
  const dados = useDadosRelatorio()
  const [periodo, setPeriodo] = useState<PeriodoRelatorio>('30d')
  const [concursoId, setConcursoId] = useState('')
  const hoje = hojeISO()
  const { inicio, fim } = intervaloDoPeriodo(periodo, hoje)

  const r = useMemo(() => {
    if (!dados) return null
    const sessoes = dados.sessoes.filter((s) => dentro(diaLocal(s.inicio), inicio, fim) && (!concursoId || s.concursoId === concursoId))
    const questoes = dados.questoes.filter((q) => dentro(q.data, inicio, fim) && (!concursoId || q.concursoId === concursoId))
    const erros = dados.erros.filter((e) => dentro(e.data, inicio, fim) && (!concursoId || e.concursoId === concursoId))
    const revisoes = dados.revisoes.filter((x) => dentro(diaLocal(x.data), inicio, fim))
    const atividades = dados.atividades.filter((a) => !a.prazo || dentro(diaLocal(a.prazo), inicio, fim))
    const nomeDisc = new Map(dados.disciplinas.map((d) => [d.id, d.nome]))
    return {
      sessoes, questoes, erros, revisoes, atividades,
      segundos: sessoes.reduce((a, s) => a + s.duracaoSegundos, 0),
      media: mediaPorDiaEstudado(sessoes),
      semanas: segundosPorSemana(sessoes),
      categorias: segundosPorCategoria(sessoes),
      q: resumir(questoes),
      evolucao: evolucaoSemanal(questoes),
      porDisc: desempenhoPor(questoes, (x) => (x.disciplinaId ? nomeDisc.get(x.disciplinaId) : undefined)).slice(0, 8),
      motivos: Object.entries(erros.reduce<Record<string, number>>((m, e) => ({ ...m, [e.motivo]: (m[e.motivo] ?? 0) + 1 }), {})).sort(([, a], [, b]) => b - a),
      rev: resumoRevisoes(revisoes.map((x) => x.nota)),
    }
  }, [dados, inicio, fim, concursoId])

  if (!dados || !r) return null
  const temAlgo = r.sessoes.length + r.questoes.length + r.erros.length + r.revisoes.length > 0
  const vocab = resumoVocabulos(dados.vocabulos)
  const pendentesCartoes = dados.cartoes.filter((c) => estaPendente(c.proximaRevisao, new Date())).length
  const concluidas = dados.atividades.filter((a) => a.concluida).length
  const mediaGeral = mediaDe(dados.atividades)

  const exportar = () => {
    const linhas = resumoDiario(r.sessoes, r.questoes, r.revisoes).map((l) => [l.dia, l.minutos, l.questoes, l.acertos, l.revisoes])
    baixarArquivo(nomeArquivo('csv', new Date(), 'relatorio'), montarCsv(['dia', 'minutos_estudados', 'questoes', 'acertos', 'revisoes_flashcards'], linhas), 'text/csv;charset=utf-8')
  }

  return (
    <div className="animate-entrada">
      <PageHeader titulo="Relatórios" descricao="Produtividade e evolução calculadas só com o que você registrou." acoes={<Button variante="suave" onClick={exportar} disabled={!temAlgo}><Download size={18} aria-hidden /> Exportar CSV</Button>} />

      <div className="mb-5 grid gap-2 sm:grid-cols-2 lg:max-w-xl">
        <Select aria-label="Período" value={periodo} onChange={(e) => setPeriodo(e.target.value as PeriodoRelatorio)}>
          {(Object.keys(rotuloPeriodo) as PeriodoRelatorio[]).map((p) => <option key={p} value={p}>{rotuloPeriodo[p]}</option>)}
        </Select>
        <Select aria-label="Concurso" value={concursoId} onChange={(e) => setConcursoId(e.target.value)}>
          <option value="">Todos os concursos</option>
          {dados.concursos.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
        </Select>
      </div>
      {concursoId && <p className="mb-4 text-xs text-cinza-500">O filtro de concurso vale para horas, questões e erros. Flashcards, faculdade e idiomas não são ligados a um concurso.</p>}

      {!temAlgo && <Card className="mb-5"><p className="text-sm text-cinza-600">Nenhum registro neste período. Sessões do Pomodoro, questões, erros e revisões de flashcards aparecem aqui assim que existirem.</p></Card>}

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard rotulo="Tempo estudado" valor={r.segundos ? formatarDuracao(r.segundos) : '—'} detalhe={r.media.mediaSegundos !== null ? `${r.media.dias} ${r.media.dias === 1 ? 'dia' : 'dias'} · média ${formatarDuracao(r.media.mediaSegundos)}/dia` : 'Sem sessões'} />
        <StatCard rotulo="Questões" valor={r.q.questoes ? String(r.q.questoes) : '—'} detalhe={r.q.questoes ? `${r.q.acertos} acertos · ${formatarTaxa(r.q.taxaAcerto)}` : 'Sem registros'} />
        <StatCard rotulo="Revisões de flashcards" valor={r.rev.total ? String(r.rev.total) : '—'} detalhe={r.rev.total ? `Lembrança ${formatarTaxa(r.rev.taxaLembranca)}` : 'Sem revisões'} />
        <StatCard rotulo="Erros registrados" valor={r.erros.length ? String(r.erros.length) : '—'} detalhe={r.erros.length ? `${r.erros.filter((e) => e.situacaoRevisao === 'pendente').length} pendentes` : 'Sem erros'} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="mb-3 font-semibold text-roxo-900">Horas por semana</h2>
          <BarList rotulo="Tempo por semana" vazio="Sem sessões no período." formatar={(v) => formatarDuracao(v)} itens={r.semanas.map((s) => ({ chave: s.semana, rotulo: semanaRotulo(s.semana), valor: s.segundos }))} />
        </Card>
        <Card>
          <h2 className="mb-3 font-semibold text-roxo-900">Horas por área</h2>
          <BarList rotulo="Tempo por área" vazio="Sem sessões no período." formatar={(v) => formatarDuracao(v)} itens={r.categorias.map((c) => ({ chave: c.categoria, rotulo: rotuloCategoriaSessao[c.categoria] ?? c.categoria, valor: c.segundos }))} />
        </Card>
        <Card>
          <h2 className="mb-1 font-semibold text-roxo-900">Taxa de acerto por semana</h2>
          <LinhaEvolucao titulo="Taxa de acerto por semana" dados={r.evolucao.map((e) => ({ semana: e.rotulo, acerto: Math.round(e.taxaAcerto ?? 0) }))} eixoX="semana" series={[{ chave: 'acerto', nome: 'Acerto', cor: '#8b5cf6' }]} sufixo="%" maximo={100} />
        </Card>
        <Card>
          <h2 className="mb-3 font-semibold text-roxo-900">Questões por disciplina</h2>
          <BarList rotulo="Questões por disciplina" vazio="Sem questões com disciplina no período." formatar={(v) => `${v}`} itens={r.porDisc.map((d) => ({ chave: d.chave, rotulo: d.rotulo, valor: d.questoes, detalhe: formatarTaxa(d.taxaAcerto) }))} />
        </Card>
        <Card>
          <h2 className="mb-3 font-semibold text-roxo-900">Erros por motivo</h2>
          <BarList rotulo="Erros por motivo" vazio="Sem erros no período." itens={r.motivos.map(([m, n]) => ({ chave: m, rotulo: rotuloMotivo[m as Motivo] ?? m, valor: n }))} />
        </Card>
        <Card>
          <h2 className="mb-3 font-semibold text-roxo-900">Flashcards por nota</h2>
          <BarList rotulo="Revisões por nota" vazio="Sem revisões no período." itens={r.rev.total ? (Object.keys(rotuloNota) as Array<keyof typeof rotuloNota>).map((n) => ({ chave: n, rotulo: rotuloNota[n], valor: r.rev.porNota[n] })) : []} />
        </Card>
      </div>

      <h2 className="mb-3 mt-6 font-semibold text-roxo-900">Situação atual (não depende do período)</h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard rotulo="Flashcards para estudar" valor={dados.cartoes.length ? String(pendentesCartoes) : '—'} detalhe={`${dados.cartoes.length} no total`} />
        <StatCard rotulo="Palavras dominadas" valor={vocab.total ? `${vocab.dominados} de ${vocab.total}` : '—'} detalhe={`${dados.idiomas.length} ${dados.idiomas.length === 1 ? 'idioma' : 'idiomas'}`} />
        <StatCard rotulo="Atividades concluídas" valor={dados.atividades.length ? `${concluidas} de ${dados.atividades.length}` : '—'} detalhe={`${dados.cursos.length} ${dados.cursos.length === 1 ? 'curso' : 'cursos'}`} />
        <StatCard rotulo="Média das notas" valor={formatarNota(mediaGeral)} detalhe="Escala de 0 a 10" />
      </div>
    </div>
  )
}
