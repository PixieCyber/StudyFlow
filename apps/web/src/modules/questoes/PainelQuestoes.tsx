import { subDays, format } from 'date-fns'
import { useLiveQuery } from 'dexie-react-hooks'
import { ListChecks, Pencil, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { BarList } from '@/components/charts/BarList'
import { LinhaEvolucao } from '@/components/charts/LinhaEvolucao'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState } from '@/components/ui/EmptyState'
import { Input, Select } from '@/components/ui/Field'
import { RowMenu } from '@/components/ui/RowMenu'
import { StatCard } from '@/components/ui/StatCard'
import { Tabs } from '@/components/ui/Tabs'
import type { RegistroLocal } from '@/database/types'
import { useOpcoesConcurso } from '@/modules/concursos/hooks'
import { repositorios } from '@/repositories'
import { desempenhoPor, evolucaoSemanal, formatarTaxa, noPeriodo, resumir } from '@/services/desempenho'
import { formatarHoras } from '@/services/progressoCronograma'
import { dataMedia } from '@/utils/datas'
import { normalizarTexto } from '@/utils/texto'
import { RegistroFormDialog } from './RegistroFormDialog'

type Registro = RegistroLocal<'registroQuestoes'>
type Periodo = '7' | '30' | '90' | 'tudo' | 'personalizado'

export function PainelQuestoes({ concurso }: { concurso: RegistroLocal<'concurso'> }) {
  const opcoes = useOpcoesConcurso(concurso.id)
  const registros = useLiveQuery(() => repositorios.registroQuestoes.listarPor('concursoId', concurso.id), [concurso.id])
  const [periodo, setPeriodo] = useState<Periodo>('30')
  const [de, setDe] = useState('')
  const [ate, setAte] = useState('')
  const [fDisc, setFDisc] = useState('')
  const [fBanca, setFBanca] = useState('')
  const [form, setForm] = useState<{ registro?: Registro } | null>(null)
  const [excluindo, setExcluindo] = useState<Registro | null>(null)

  const nomeDisc = (r: { disciplinaId: string | null }) => (r.disciplinaId ? opcoes?.nomeDisciplina.get(r.disciplinaId) : undefined)
  const nomeTop = (r: { topicoId: string | null }) => (r.topicoId ? opcoes?.nomeTopico.get(r.topicoId) : undefined)

  const filtrados = useMemo(() => {
    const [inicio, fim] =
      periodo === 'tudo' ? [undefined, undefined]
        : periodo === 'personalizado' ? [de || undefined, ate || undefined]
          : [format(subDays(new Date(), Number(periodo) - 1), 'yyyy-MM-dd'), undefined]
    return noPeriodo(registros ?? [], inicio, fim)
      .filter((r) => !fDisc || normalizarTexto(nomeDisc(r) ?? '') === fDisc)
      .filter((r) => !fBanca || normalizarTexto(r.banca ?? '') === fBanca)
      .sort((a, b) => b.data.localeCompare(a.data) || b.createdAt.localeCompare(a.createdAt))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [registros, opcoes, periodo, de, ate, fDisc, fBanca])

  const opcoesFiltro = useMemo(() => {
    const discs = new Map<string, string>()
    for (const d of opcoes?.disciplinas ?? []) discs.set(normalizarTexto(d.nome), d.nome)
    const bancas = new Map<string, string>()
    for (const r of registros ?? []) if (r.banca) bancas.set(normalizarTexto(r.banca), r.banca)
    const ordenar = (m: Map<string, string>) => [...m].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'))
    return { discs: ordenar(discs), bancas: ordenar(bancas) }
  }, [opcoes, registros])

  if (!registros || !opcoes) return null
  const r = resumir(filtrados)
  const porDisc = desempenhoPor(filtrados, nomeDisc)
  const porAssunto = desempenhoPor(filtrados, nomeTop)
  const evolucao = evolucaoSemanal([...filtrados].reverse())
  const barras = (lista: typeof porDisc) => lista.map((d) => ({ chave: d.chave, rotulo: d.rotulo, valor: d.taxaAcerto ?? 0, detalhe: `${d.acertos}/${d.questoes}` }))

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-roxo-900">Questões e desempenho</h2>
        <Button onClick={() => setForm({})}><Plus size={18} aria-hidden /> Registrar questões</Button>
      </div>

      {registros.length === 0 ? (
        <EmptyState icone={ListChecks} titulo="Nenhuma questão registrada" texto="Registre as baterias de questões (quantidade e acertos) para acompanhar a taxa de acerto por disciplina e assunto." />
      ) : (
        <>
          <div className="mb-4 flex flex-col gap-2">
            <Tabs rotulo="Período" valor={periodo} aoMudar={setPeriodo} abas={[
              { valor: '7', rotulo: '7 dias' }, { valor: '30', rotulo: '30 dias' }, { valor: '90', rotulo: '90 dias' },
              { valor: 'tudo', rotulo: 'Tudo' }, { valor: 'personalizado', rotulo: 'Escolher datas' },
            ]} />
            <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
              {periodo === 'personalizado' && (
                <>
                  <Input type="date" aria-label="De" value={de} onChange={(e) => setDe(e.target.value)} />
                  <Input type="date" aria-label="Até" value={ate} onChange={(e) => setAte(e.target.value)} />
                </>
              )}
              <Select aria-label="Filtrar por disciplina" value={fDisc} onChange={(e) => setFDisc(e.target.value)}>
                <option value="">Todas as disciplinas</option>
                {opcoesFiltro.discs.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
              </Select>
              <Select aria-label="Filtrar por banca" value={fBanca} onChange={(e) => setFBanca(e.target.value)}>
                <option value="">Todas as bancas</option>
                {opcoesFiltro.bancas.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
              </Select>
            </div>
          </div>

          <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard rotulo="Questões" valor={String(r.questoes)} detalhe={r.minutos ? `${formatarHoras(r.minutos)} de prática` : undefined} />
            <StatCard rotulo="Acertos" valor={String(r.acertos)} detalhe={`${r.erros} ${r.erros === 1 ? 'erro' : 'erros'}`} />
            <StatCard rotulo="Taxa de acerto" valor={formatarTaxa(r.taxaAcerto)} />
            <StatCard rotulo="Taxa de erro" valor={formatarTaxa(r.taxaErro)} />
          </div>

          {filtrados.length === 0 ? (
            <p className="rounded-card bg-white/60 p-6 text-center text-sm text-cinza-500">Nenhum registro com esses filtros.</p>
          ) : (
            <div className="flex flex-col gap-4">
              <Card>
                <h3 className="mb-1 font-semibold text-roxo-900">Evolução ao longo do tempo</h3>
                <p className="mb-3 text-xs text-cinza-500">Taxa de acerto e de erro por semana</p>
                <LinhaEvolucao titulo="Evolução semanal da taxa de acerto" dados={evolucao} eixoX="rotulo" sufixo="%" maximo={100}
                  series={[{ chave: 'taxaAcerto', nome: 'Acerto', cor: '#8f6fd1' }, { chave: 'taxaErro', nome: 'Erro', cor: '#ea86b9' }]} />
              </Card>
              <div className="grid gap-4 lg:grid-cols-2">
                <Card><h3 className="mb-3 font-semibold text-roxo-900">Desempenho por disciplina</h3>
                  <BarList rotulo="Taxa de acerto por disciplina" itens={barras(porDisc)} formatar={(v) => `${Math.round(v)}%`} vazio="Vincule os registros a disciplinas para ver este indicador." /></Card>
                <Card><h3 className="mb-3 font-semibold text-roxo-900">Desempenho por assunto</h3>
                  <BarList rotulo="Taxa de acerto por assunto" itens={barras(porAssunto.slice(0, 10))} formatar={(v) => `${Math.round(v)}%`} vazio="Vincule os registros a assuntos para ver este indicador." /></Card>
              </div>
              <Card>
                <h3 className="mb-2 font-semibold text-roxo-900">Registros</h3>
                <ul className="divide-y divide-lilas-100">
                  {filtrados.map((x) => (
                    <li key={x.id} className="flex items-center gap-3 py-2.5">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm text-roxo-900">
                          <strong>{x.acertos}/{x.total}</strong> · {Math.round((x.acertos / x.total) * 100)}%
                          <span className="text-cinza-500"> · {[nomeDisc(x), nomeTop(x)].filter(Boolean).join(' › ') || 'Sem disciplina'}</span>
                        </p>
                        <p className="text-xs text-cinza-500">{[dataMedia(x.data), x.banca, x.fonte, x.tempoMinutos !== undefined && `${x.tempoMinutos} min`].filter(Boolean).join(' · ')}</p>
                      </div>
                      <RowMenu rotulo="Ações do registro" acoes={[
                        { rotulo: 'Editar', icone: Pencil, aoClicar: () => setForm({ registro: x }) },
                        { rotulo: 'Excluir', icone: Trash2, perigo: true, aoClicar: () => setExcluindo(x) },
                      ]} />
                    </li>
                  ))}
                </ul>
              </Card>
            </div>
          )}
        </>
      )}

      <RegistroFormDialog aberto={form !== null} aoFechar={() => setForm(null)} concurso={concurso} opcoes={opcoes} registro={form?.registro} />
      <ConfirmDialog aberto={excluindo !== null} titulo="Excluir registro" mensagem="Este registro de questões será excluído e sai das estatísticas." rotuloConfirmar="Excluir" perigo aoConfirmar={() => repositorios.registroQuestoes.remover(excluindo!.id)} aoFechar={() => setExcluindo(null)} />
    </div>
  )
}
