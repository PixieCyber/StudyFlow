import { useLiveQuery } from 'dexie-react-hooks'
import { Pause, Play, SkipForward, Square, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { PageHeader } from '@/components/PageHeader'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Campo, Select } from '@/components/ui/Field'
import { Progress } from '@/components/ui/Progress'
import type { RegistroLocal } from '@/database/types'
import { SeletorAssunto, SeletorDisciplina } from '@/modules/concursos/components/SeletoresConteudo'
import { useOpcoesConcurso } from '@/modules/concursos/hooks'
import { useDadosFlashcards } from '@/modules/flashcards/hooks'
import { repositorios } from '@/repositories'
import { lerConfiguracao } from '@/services/configuracao'
import { diaLocal, formatarDuracao } from '@/services/painel'
import { CONFIG_PADRAO, decorrido, formatarRelogio, restante, rotuloFase, type Categoria } from '@/services/pomodoro'
import { cn } from '@/utils/cn'
import { hojeISO } from '@/utils/datas'
import { usePomodoro } from './PomodoroContext'

type Sessao = RegistroLocal<'sessaoEstudo'>

export const rotuloCategoria: Record<Categoria, string> = {
  concurso: 'Concurso', faculdade: 'Faculdade', curso: 'Curso', idioma: 'Idioma', outro: 'Outro',
}

export function PomodoroPage() {
  const p = usePomodoro()
  const { estado, agora } = p
  const dados = useDadosFlashcards()
  const config = useLiveQuery(async () => (await lerConfiguracao(repositorios.configuracao))?.pomodoro ?? CONFIG_PADRAO, [])
  const sessoes = useLiveQuery(async () => (await repositorios.sessaoEstudo.listar()).sort((a, b) => b.inicio.localeCompare(a.inicio)), [])
  const [excluindo, setExcluindo] = useState<Sessao | null>(null)
  const v = estado.vinculo
  const opcoes = useOpcoesConcurso(v.categoria === 'concurso' ? v.concursoId ?? undefined : undefined)

  // Mudou a configuração: a fase que ainda não começou usa as novas durações.
  useEffect(() => { if (config) p.aplicarConfig(config) }, [config]) // eslint-disable-line react-hooks/exhaustive-deps

  const hoje = hojeISO()
  const deHoje = useMemo(() => (sessoes ?? []).filter((s) => diaLocal(s.inicio) === hoje), [sessoes, hoje])

  const mudavel = estado.status === 'pronto'
  const emFoco = estado.fase === 'foco'
  const falta = restante(estado, agora)
  const pct = estado.duracaoMs ? (decorrido(estado, agora) / estado.duracaoMs) * 100 : 0
  const ciclosMeta = config?.ciclosAtePausaLonga ?? CONFIG_PADRAO.ciclosAtePausaLonga

  const nomeVinculo = (s: Sessao) => {
    if (s.categoria === 'concurso') {
      const nome = s.concursoId ? dados?.nomeConcurso.get(s.concursoId) : undefined
      const disc = s.disciplinaId ? dados?.nomeDisciplina.get(s.disciplinaId) : undefined
      return [nome, disc].filter(Boolean).join(' › ') || 'Concurso'
    }
    if (s.categoria === 'idioma') return dados?.idiomas.find((i) => i.id === s.idiomaId)?.nome ?? 'Idioma'
    if (s.categoria === 'faculdade' || s.categoria === 'curso') return dados?.cursos.find((c) => c.id === s.cursoId)?.nome ?? rotuloCategoria[s.categoria]
    return rotuloCategoria[s.categoria]
  }

  const cursosDaCategoria = (dados?.cursos ?? []).filter((c) => (v.categoria === 'faculdade' ? c.tipo === 'graduacao' : c.tipo === 'livre'))

  return (
    <div className="animate-entrada">
      <PageHeader titulo="Pomodoro" descricao="Foco com pausas. Cada foco vira uma sessão de estudo registrada." />

      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <Card className="text-center">
          <Badge tom={emFoco ? 'roxo' : 'rosa'}>{rotuloFase[estado.fase]}{estado.status === 'pausado' ? ' · pausado' : ''}</Badge>
          <p className="my-4 text-6xl font-semibold tabular-nums tracking-tight text-roxo-900 sm:text-7xl" role="timer" aria-live="off" data-testid="relogio">
            {formatarRelogio(falta)}
          </p>
          <Progress valor={pct} rotulo="Progresso da fase" className="mx-auto mb-5 max-w-sm" />
          <div className="flex flex-wrap items-center justify-center gap-2">
            {estado.status === 'pronto' && (
              <>
                <Button onClick={p.iniciar}><Play size={18} aria-hidden /> {emFoco ? 'Iniciar foco' : 'Iniciar pausa'}</Button>
                {!emFoco && <Button variante="suave" onClick={p.encerrar}><SkipForward size={18} aria-hidden /> Pular pausa</Button>}
              </>
            )}
            {estado.status === 'rodando' && <Button onClick={p.pausar}><Pause size={18} aria-hidden /> Pausar</Button>}
            {estado.status === 'pausado' && <Button onClick={p.retomar}><Play size={18} aria-hidden /> Retomar</Button>}
            {estado.status !== 'pronto' && (
              <Button variante="suave" onClick={p.encerrar}>
                {emFoco ? <><Square size={16} aria-hidden /> Encerrar foco</> : <><SkipForward size={18} aria-hidden /> Pular pausa</>}
              </Button>
            )}
          </div>
          <div className="mt-5 flex items-center justify-center gap-1.5" aria-label={`${estado.ciclosFeitos} de ${ciclosMeta} focos até a pausa longa`} role="img">
            {Array.from({ length: ciclosMeta }, (_, i) => (
              <span key={i} className={cn('size-2.5 rounded-full', i < estado.ciclosFeitos ? 'bg-roxo-600' : 'bg-lilas-200')} />
            ))}
          </div>
          <p className="mt-2 text-xs text-cinza-500">
            {emFoco ? 'Encerrar antes do fim registra o tempo estudado, se passar de 1 minuto.' : 'A pausa não conta como estudo.'}
            {' '}O alarme só toca com o StudyFlow aberto.
          </p>
        </Card>

        <Card>
          <h2 className="mb-3 font-semibold text-roxo-900">O que você vai estudar</h2>
          <div className="flex flex-col gap-3">
            <Campo rotulo="Categoria">
              {(f) => (
                <Select {...f} disabled={!mudavel} value={v.categoria} onChange={(e) => p.vincular({ categoria: e.target.value as Categoria, concursoId: null, editalId: null, disciplinaId: null, topicoId: null, cursoId: null, idiomaId: null })}>
                  {(Object.keys(rotuloCategoria) as Categoria[]).map((c) => <option key={c} value={c}>{rotuloCategoria[c]}</option>)}
                </Select>
              )}
            </Campo>
            {v.categoria === 'concurso' && (
              <>
                <Campo rotulo="Concurso">
                  {(f) => (
                    <Select {...f} disabled={!mudavel} value={v.concursoId ?? ''} onChange={(e) => p.vincular({ ...v, concursoId: e.target.value || null, editalId: null, disciplinaId: null, topicoId: null })}>
                      <option value="">Escolha…</option>
                      {(dados?.concursos ?? []).filter((c) => !c.arquivado).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                    </Select>
                  )}
                </Campo>
                {opcoes && v.concursoId && mudavel && (
                  <>
                    <SeletorDisciplina opcoes={opcoes} valor={v.disciplinaId ?? ''} aoMudar={(id) => p.vincular({ ...v, disciplinaId: id || null, editalId: opcoes.disciplinas.find((d) => d.id === id)?.editalId ?? null, topicoId: null })} />
                    <SeletorAssunto opcoes={opcoes} disciplinaId={v.disciplinaId ?? ''} valor={v.topicoId ?? ''} aoMudar={(id) => p.vincular({ ...v, topicoId: id || null })} />
                  </>
                )}
              </>
            )}
            {(v.categoria === 'faculdade' || v.categoria === 'curso') && (
              <Campo rotulo={v.categoria === 'faculdade' ? 'Faculdade' : 'Curso'} dica={cursosDaCategoria.length ? undefined : 'Ainda não há registros. Você pode estudar sem escolher.'}>
                {(f) => (
                  <Select {...f} disabled={!mudavel || !cursosDaCategoria.length} value={v.cursoId ?? ''} onChange={(e) => p.vincular({ ...v, cursoId: e.target.value || null })}>
                    <option value="">Sem vínculo</option>
                    {cursosDaCategoria.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                  </Select>
                )}
              </Campo>
            )}
            {v.categoria === 'idioma' && (
              <Campo rotulo="Idioma" dica={dados?.idiomas.length ? undefined : 'Ainda não há idiomas cadastrados. Você pode estudar sem escolher.'}>
                {(f) => (
                  <Select {...f} disabled={!mudavel || !dados?.idiomas.length} value={v.idiomaId ?? ''} onChange={(e) => p.vincular({ ...v, idiomaId: e.target.value || null })}>
                    <option value="">Sem vínculo</option>
                    {(dados?.idiomas ?? []).map((i) => <option key={i.id} value={i.id}>{i.nome}</option>)}
                  </Select>
                )}
              </Campo>
            )}
            {!mudavel && <p className="text-xs text-cinza-500">Para trocar, encerre a fase atual.</p>}
          </div>
        </Card>
      </div>

      <section aria-label="Sessões" className="mt-6">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold text-roxo-900">Sessões registradas</h2>
          {deHoje.length > 0 && (
            <p className="text-sm text-cinza-600">Hoje: <strong className="text-roxo-900">{formatarDuracao(deHoje.reduce((a, s) => a + s.duracaoSegundos, 0))}</strong> em {deHoje.length} {deHoje.length === 1 ? 'sessão' : 'sessões'}</p>
          )}
        </div>
        {!sessoes?.length ? (
          <p className="rounded-card border border-dashed border-lilas-200 bg-white/60 p-6 text-center text-sm text-cinza-500">Nenhuma sessão ainda. Inicie um foco: ao terminar (ou encerrar), ele aparece aqui e no painel.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {sessoes.slice(0, 20).map((s) => (
              <li key={s.id} className="flex items-center gap-3 rounded-card border border-lilas-100 bg-white p-3 shadow-suave">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-roxo-900">{nomeVinculo(s)}</p>
                  <p className="text-xs text-cinza-500">
                    {new Date(s.inicio).toLocaleString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                    {s.pausas.length > 0 && ` · ${s.pausas.length} ${s.pausas.length === 1 ? 'pausa' : 'pausas'}`}
                  </p>
                </div>
                <Badge tom={s.ciclosPomodoro ? 'verde' : 'cinza'}>{s.ciclosPomodoro ? 'Ciclo completo' : 'Encerrado antes'}</Badge>
                <span className="w-16 shrink-0 text-right text-sm font-medium text-roxo-700">{formatarDuracao(s.duracaoSegundos)}</span>
                <button type="button" aria-label="Excluir sessão" onClick={() => setExcluindo(s)} className="grid size-10 shrink-0 place-items-center rounded-xl text-cinza-400 hover:bg-lilas-50 hover:text-roxo-700">
                  <Trash2 size={16} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ConfirmDialog aberto={excluindo !== null} titulo="Excluir sessão" mensagem="A sessão sai do histórico e das horas do painel." rotuloConfirmar="Excluir" perigo aoConfirmar={() => repositorios.sessaoEstudo.remover(excluindo!.id)} aoFechar={() => setExcluindo(null)} />
    </div>
  )
}
