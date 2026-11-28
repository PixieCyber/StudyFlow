import { BookOpen, ChevronsDownUp, ChevronsUpDown, Pencil, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState } from '@/components/ui/EmptyState'
import { LoteDialog } from '@/components/ui/LoteDialog'
import { NomeDialog } from '@/components/ui/NomeDialog'
import { Progress } from '@/components/ui/Progress'
import { db } from '@/database'
import type { RegistroLocal } from '@/database/types'
import { NotFoundPage } from '@/pages/NotFoundPage'
import { removerArvore, repositorios } from '@/repositories'
import { definirStatusTopico, duplicarDisciplina, duplicarTopico, moverNaLista, reordenar } from '@/services/estrutura'
import { criarDisciplinasEmLote, criarTopicosEmLote } from '@/services/lote'
import { calcular, estaEstudado, folhas, formatarPercentual, progressoPorDisciplina, VAZIO } from '@/services/progresso'
import { cn } from '@/utils/cn'
import { Breadcrumb } from '../components/Breadcrumb'
import { DisciplinaCard } from '../components/DisciplinaCard'
import { useArvoreEdital, useConcurso, useEdital } from '../hooks'

type Disciplina = RegistroLocal<'disciplina'>
type Topico = RegistroLocal<'topico'>
type Filtro = 'todos' | 'pendentes' | 'revisar'

type Acao =
  | { tipo: 'disciplinas' }
  | { tipo: 'assuntos'; disciplina: Disciplina }
  | { tipo: 'subs'; topico: Topico }
  | { tipo: 'renomear-edital' }
  | { tipo: 'renomear-disciplina'; disciplina: Disciplina }
  | { tipo: 'renomear-topico'; topico: Topico }
  | { tipo: 'excluir-disciplina'; disciplina: Disciplina }
  | { tipo: 'excluir-topico'; topico: Topico }

const filtros: Record<Filtro, { rotulo: string; teste: (t: Topico) => boolean }> = {
  todos: { rotulo: 'Todos', teste: () => true },
  pendentes: { rotulo: 'A estudar', teste: (t) => !estaEstudado(t.status) },
  revisar: { rotulo: 'Revisar', teste: (t) => t.status === 'revisar' },
}

export function EditalPage() {
  const { concursoId, editalId } = useParams()
  const concurso = useConcurso(concursoId)
  const edital = useEdital(editalId)
  const arvore = useArvoreEdital(editalId)
  const [acao, setAcao] = useState<Acao | null>(null)
  const [recolhidas, setRecolhidas] = useState<Set<string>>(new Set())
  const [filtro, setFiltro] = useState<Filtro>('todos')

  const disciplinas = arvore?.disciplinas ?? []
  const topicos = arvore?.topicos ?? []
  const porDisciplina = useMemo(() => progressoPorDisciplina(topicos), [topicos])
  const geral = useMemo(() => calcular(folhas(topicos)), [topicos])

  if (!concurso || !edital) return null
  // O edital precisa pertencer ao concurso do endereço (evita misturar concursos)
  if (!concurso.registro || !edital.registro || edital.registro.concursoId !== concurso.registro.id) {
    return <NotFoundPage />
  }
  const c = concurso.registro
  const e = edital.registro
  const base = { concursoId: c.id, editalId: e.id }
  const fechar = () => setAcao(null)

  const alternar = (id: string) =>
    setRecolhidas((atual) => {
      const nova = new Set(atual)
      if (nova.has(id)) nova.delete(id)
      else nova.add(id)
      return nova
    })
  const todasRecolhidas = disciplinas.length > 0 && disciplinas.every((d) => recolhidas.has(d.id))

  const moverDisciplina = (d: Disciplina, direcao: -1 | 1) => {
    const nova = moverNaLista(disciplinas.map((x) => x.id), d.id, direcao)
    if (nova) void reordenar(db, 'disciplina', nova)
  }

  return (
    <div className="animate-entrada">
      <Breadcrumb
        itens={[
          { rotulo: 'Concursos', para: '/concursos' },
          { rotulo: c.nome, para: `/concursos/${c.id}` },
          { rotulo: e.nome },
        ]}
      />

      <header className="mb-5 flex items-start justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight text-roxo-900">{e.nome}</h1>
        <Button variante="fantasma" onClick={() => setAcao({ tipo: 'renomear-edital' })} aria-label="Renomear edital">
          <Pencil size={16} aria-hidden /> <span className="hidden sm:inline">Renomear</span>
        </Button>
      </header>

      <Card className="mb-6 border-transparent bg-gradient-to-br from-rosa-50 to-lilas-100">
        <div className="mb-2 flex items-end justify-between gap-3">
          <div>
            <h2 className="font-semibold text-roxo-900">Progresso do edital</h2>
            <p className="text-xs text-cinza-500">
              {geral.total ? `${geral.concluidos} de ${geral.total} itens estudados` : 'Cadastre disciplinas e assuntos para começar'}
            </p>
          </div>
          <span className="text-2xl font-semibold text-roxo-700">{formatarPercentual(geral.percentual)}</span>
        </div>
        <Progress valor={geral.percentual} rotulo="Progresso do edital" className="h-3 bg-white/70" />
      </Card>

      {arvore && disciplinas.length === 0 ? (
        <EmptyState
          icone={BookOpen}
          titulo="Edital vazio"
          texto="Adicione as disciplinas e depois os assuntos. Você pode colar a lista do edital, uma linha por item."
          acao={
            <Button onClick={() => setAcao({ tipo: 'disciplinas' })}>
              <Plus size={18} aria-hidden /> Adicionar disciplinas
            </Button>
          }
        />
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div role="tablist" aria-label="Filtrar assuntos" className="inline-flex rounded-xl bg-lilas-100 p-1">
              {(Object.keys(filtros) as Filtro[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  role="tab"
                  aria-selected={filtro === f}
                  onClick={() => setFiltro(f)}
                  className={cn(
                    'min-h-9 rounded-lg px-3 text-sm font-medium',
                    filtro === f ? 'bg-white text-roxo-700 shadow-suave' : 'text-cinza-600',
                  )}
                >
                  {filtros[f].rotulo}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <Button
                variante="fantasma"
                onClick={() => setRecolhidas(todasRecolhidas ? new Set() : new Set(disciplinas.map((d) => d.id)))}
              >
                {todasRecolhidas ? <ChevronsUpDown size={16} aria-hidden /> : <ChevronsDownUp size={16} aria-hidden />}
                {todasRecolhidas ? 'Expandir' : 'Recolher'}
              </Button>
              <Button variante="suave" onClick={() => setAcao({ tipo: 'disciplinas' })}>
                <Plus size={16} aria-hidden /> Disciplinas
              </Button>
            </div>
          </div>

          <div className="flex flex-col gap-3">
            {disciplinas.map((d, i) => (
              <DisciplinaCard
                key={d.id}
                disciplina={d}
                topicos={topicos.filter((t) => t.disciplinaId === d.id)}
                mostrar={filtros[filtro].teste}
                progresso={porDisciplina.get(d.id) ?? VAZIO}
                recolhida={recolhidas.has(d.id)}
                aoAlternar={() => alternar(d.id)}
                primeira={i === 0}
                ultima={i === disciplinas.length - 1}
                aoAdicionarAssuntos={(disciplina) => setAcao({ tipo: 'assuntos', disciplina })}
                aoRenomearDisciplina={(disciplina) => setAcao({ tipo: 'renomear-disciplina', disciplina })}
                aoDuplicarDisciplina={(disciplina) => void duplicarDisciplina(db, disciplina.id)}
                aoMoverDisciplina={moverDisciplina}
                aoExcluirDisciplina={(disciplina) => setAcao({ tipo: 'excluir-disciplina', disciplina })}
                aoMudarStatus={(t, s) => void definirStatusTopico(db, t.id, s)}
                aoAdicionarSubs={(topico) => setAcao({ tipo: 'subs', topico })}
                aoRenomear={(topico) => setAcao({ tipo: 'renomear-topico', topico })}
                aoDuplicar={(t) => void duplicarTopico(db, t.id)}
                aoMover={(t, irmaos, direcao) => {
                  const nova = moverNaLista(irmaos.map((x) => x.id), t.id, direcao)
                  if (nova) void reordenar(db, 'topico', nova)
                }}
                aoExcluir={(topico) => setAcao({ tipo: 'excluir-topico', topico })}
              />
            ))}
          </div>
        </>
      )}

      <LoteDialog
        aberto={acao?.tipo === 'disciplinas'}
        titulo="Adicionar disciplinas"
        rotulo="Disciplinas"
        dica="Uma por linha. Ex.: Língua Portuguesa"
        semNiveis
        aoSalvar={(texto) => criarDisciplinasEmLote(db, base, texto)}
        aoFechar={fechar}
      />
      <LoteDialog
        aberto={acao?.tipo === 'assuntos'}
        titulo={acao?.tipo === 'assuntos' ? `Assuntos de ${acao.disciplina.nome}` : ''}
        rotulo="Assuntos"
        dica='Um por linha. Comece a linha com "-" ou com recuo para criar subassuntos do assunto acima.'
        aoSalvar={(texto) =>
          acao?.tipo === 'assuntos'
            ? criarTopicosEmLote(db, { ...base, disciplinaId: acao.disciplina.id, parentId: null }, texto)
            : Promise.resolve()
        }
        aoFechar={fechar}
      />
      <LoteDialog
        aberto={acao?.tipo === 'subs'}
        titulo={acao?.tipo === 'subs' ? `Subassuntos de ${acao.topico.nome}` : ''}
        rotulo="Subassuntos"
        dica="Um por linha."
        semNiveis
        aoSalvar={(texto) =>
          acao?.tipo === 'subs'
            ? criarTopicosEmLote(db, { ...base, disciplinaId: acao.topico.disciplinaId, parentId: acao.topico.id }, texto)
            : Promise.resolve()
        }
        aoFechar={fechar}
      />
      <NomeDialog
        aberto={acao?.tipo === 'renomear-edital'}
        titulo="Renomear edital"
        rotulo="Nome do edital"
        valorInicial={e.nome}
        aoSalvar={(nome) => repositorios.edital.atualizar(e.id, { nome })}
        aoFechar={fechar}
      />
      <NomeDialog
        aberto={acao?.tipo === 'renomear-disciplina'}
        titulo="Renomear disciplina"
        rotulo="Nome da disciplina"
        valorInicial={acao?.tipo === 'renomear-disciplina' ? acao.disciplina.nome : ''}
        aoSalvar={(nome) =>
          acao?.tipo === 'renomear-disciplina' ? repositorios.disciplina.atualizar(acao.disciplina.id, { nome }) : Promise.resolve()
        }
        aoFechar={fechar}
      />
      <NomeDialog
        aberto={acao?.tipo === 'renomear-topico'}
        titulo={acao?.tipo === 'renomear-topico' && acao.topico.parentId ? 'Renomear subassunto' : 'Renomear assunto'}
        rotulo="Nome"
        valorInicial={acao?.tipo === 'renomear-topico' ? acao.topico.nome : ''}
        aoSalvar={(nome) =>
          acao?.tipo === 'renomear-topico' ? repositorios.topico.atualizar(acao.topico.id, { nome }) : Promise.resolve()
        }
        aoFechar={fechar}
      />
      <ConfirmDialog
        aberto={acao?.tipo === 'excluir-disciplina'}
        titulo="Excluir disciplina"
        mensagem={
          acao?.tipo === 'excluir-disciplina'
            ? `"${acao.disciplina.nome}" será excluída com todos os assuntos deste edital. Outros editais não são afetados.`
            : ''
        }
        rotuloConfirmar="Excluir"
        perigo
        aoConfirmar={() => (acao?.tipo === 'excluir-disciplina' ? removerArvore('disciplina', acao.disciplina.id) : undefined)}
        aoFechar={fechar}
      />
      <ConfirmDialog
        aberto={acao?.tipo === 'excluir-topico'}
        titulo="Excluir"
        mensagem={
          acao?.tipo === 'excluir-topico'
            ? `"${acao.topico.nome}" será excluído${acao.topico.parentId ? '' : ' junto com os subassuntos'}.`
            : ''
        }
        rotuloConfirmar="Excluir"
        perigo
        aoConfirmar={() => (acao?.tipo === 'excluir-topico' ? removerArvore('topico', acao.topico.id) : undefined)}
        aoFechar={fechar}
      />
    </div>
  )
}
