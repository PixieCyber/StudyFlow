import { Plus, Search, Target } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { PageHeader } from '@/components/PageHeader'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { Input } from '@/components/ui/Field'
import { Progress } from '@/components/ui/Progress'
import { formatarPercentual } from '@/services/progresso'
import { cn } from '@/utils/cn'
import { normalizarTexto } from '@/utils/texto'
import { ConcursoAcoes } from '../components/ConcursoAcoes'
import { ConcursoFormDialog } from '../components/ConcursoFormDialog'
import { DataProva, detalhesConcurso } from '../components/InfoConcurso'
import { useConcursos, useResumoConcursos } from '../hooks'
import { rotuloSituacao, tomSituacao } from '../rotulos'

type Aba = 'ativos' | 'arquivados'

export function ConcursosPage() {
  const navigate = useNavigate()
  const concursos = useConcursos()
  const resumo = useResumoConcursos()
  const [criando, setCriando] = useState(false)
  const [aba, setAba] = useState<Aba>('ativos')
  const [busca, setBusca] = useState('')

  const visiveis = useMemo(() => {
    const termo = normalizarTexto(busca)
    return (concursos ?? [])
      .filter((c) => (aba === 'arquivados' ? c.arquivado : !c.arquivado))
      .filter(
        (c) =>
          !termo ||
          [c.nome, c.instituicao, c.cargo, c.banca].some((v) => v && normalizarTexto(v).includes(termo)),
      )
      .sort((a, b) => {
        // Provas mais próximas primeiro; sem data no fim; depois por nome
        if (a.dataProva && b.dataProva) return a.dataProva.localeCompare(b.dataProva)
        if (a.dataProva) return -1
        if (b.dataProva) return 1
        return a.nome.localeCompare(b.nome, 'pt-BR')
      })
  }, [concursos, aba, busca])

  const totalArquivados = (concursos ?? []).filter((c) => c.arquivado).length

  return (
    <div className="animate-entrada">
      <PageHeader
        titulo="Concursos"
        descricao="Cada concurso tem seus próprios editais, cronogramas, erros, questões e flashcards."
        acoes={
          <Button onClick={() => setCriando(true)}>
            <Plus size={18} aria-hidden /> Novo concurso
          </Button>
        }
      />

      {concursos === undefined ? null : concursos.length === 0 ? (
        <EmptyState
          icone={Target}
          titulo="Nenhum concurso cadastrado"
          texto="Cadastre o primeiro concurso para montar os editais verticalizados e acompanhar o progresso."
          acao={
            <Button onClick={() => setCriando(true)}>
              <Plus size={18} aria-hidden /> Cadastrar concurso
            </Button>
          }
        />
      ) : (
        <>
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div role="tablist" aria-label="Filtrar concursos" className="inline-flex rounded-xl bg-lilas-100 p-1">
              {(['ativos', 'arquivados'] as Aba[]).map((a) => (
                <button
                  key={a}
                  type="button"
                  role="tab"
                  aria-selected={aba === a}
                  onClick={() => setAba(a)}
                  className={cn(
                    'min-h-9 rounded-lg px-4 text-sm font-medium',
                    aba === a ? 'bg-white text-roxo-700 shadow-suave' : 'text-cinza-600',
                  )}
                >
                  {a === 'ativos' ? 'Ativos' : `Arquivados (${totalArquivados})`}
                </button>
              ))}
            </div>
            <label className="relative sm:w-72">
              <span className="sr-only">Buscar concurso</span>
              <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-cinza-400" />
              <Input
                type="search"
                placeholder="Buscar por nome, banca, cargo…"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                className="pl-9"
              />
            </label>
          </div>

          {visiveis.length === 0 ? (
            <p className="rounded-card bg-white/60 p-6 text-center text-sm text-cinza-500">
              {busca ? 'Nenhum concurso encontrado com essa busca.' : `Nenhum concurso ${aba === 'ativos' ? 'ativo' : 'arquivado'}.`}
            </p>
          ) : (
            <ul className="grid gap-3 lg:grid-cols-2">
              {visiveis.map((c) => {
                const r = resumo?.get(c.id)
                return (
                  <li key={c.id} className="flex flex-col rounded-card border border-lilas-100 bg-white p-5 shadow-suave">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <Link to={`/concursos/${c.id}`} className="font-semibold text-roxo-900 hover:text-roxo-600 hover:underline">
                          {c.nome}
                        </Link>
                        <p className="mt-0.5 truncate text-sm text-cinza-500">{detalhesConcurso(c)}</p>
                      </div>
                      <ConcursoAcoes concurso={c} />
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <Badge tom={tomSituacao[c.situacao]}>{rotuloSituacao[c.situacao]}</Badge>
                      <DataProva data={c.dataProva} />
                    </div>
                    <div className="mt-4">
                      <div className="mb-1.5 flex justify-between text-xs text-cinza-500">
                        <span>
                          {r?.editais ? `${r.editais} ${r.editais === 1 ? 'edital' : 'editais'}` : 'Sem editais'}
                        </span>
                        <span className="font-medium text-roxo-700">{formatarPercentual(r?.percentual ?? 0)}</span>
                      </div>
                      <Progress valor={r?.percentual ?? 0} rotulo={`Progresso de ${c.nome}`} />
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}

      <ConcursoFormDialog aberto={criando} aoFechar={() => setCriando(false)} aoCriar={(id) => navigate(`/concursos/${id}`)} />
    </div>
  )
}
