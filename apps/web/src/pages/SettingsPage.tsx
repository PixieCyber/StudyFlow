import { useLiveQuery } from 'dexie-react-hooks'
import { Download, FileSpreadsheet, Upload } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { PageHeader } from '@/components/PageHeader'
import { Aviso } from '@/components/ui/Aviso'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Campo, Input, Select } from '@/components/ui/Field'
import { db } from '@/database'
import { SecaoSincronizacao } from '@/modules/sincronizacao/SecaoSincronizacao'
import { useInstallPrompt } from '@/hooks/useInstallPrompt'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import { repositorios } from '@/repositories'
import {
  analisarBackup, aplicarBackup, BackupInvalido, csvDaEntidade, exportarBackup, nomeArquivo, rotuloEntidade, type Analise,
} from '@/services/backup'
import { lerConfiguracao, salvarConfiguracao } from '@/services/configuracao'
import { CONFIG_PADRAO } from '@/services/pomodoro'
import { definirTema, type Tema } from '@/services/tema'
import { baixarArquivo } from '@/utils/download'
import type { NomeEntidade } from '@studyflow/shared'

function formatarBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 ** 2).toFixed(1)} MB`
}

function Linha({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-lilas-100 py-3 last:border-0">
      <dt className="text-sm text-cinza-600">{rotulo}</dt>
      <dd className="text-sm font-medium text-roxo-900">{valor}</dd>
    </div>
  )
}

const num = (v: string) => (v.trim() === '' ? NaN : Number(v.replace(',', '.')))

export function SettingsPage() {
  const online = useOnlineStatus()
  const { instalado } = useInstallPrompt()
  const [armazenamento, setArmazenamento] = useState<string>('Calculando…')
  const pendentes = useLiveQuery(() => db.outbox.count(), [])
  const conflitos = useLiveQuery(() => db.conflicts.count(), [])
  const [aviso, setAviso] = useState<string | null>(null)

  useEffect(() => {
    let ativo = true
    const estimar = navigator.storage?.estimate?.()
    if (!estimar) { setArmazenamento('Indisponível neste navegador'); return }
    estimar.then(({ usage }) => ativo && setArmazenamento(usage != null ? formatarBytes(usage) : 'Indisponível')).catch(() => ativo && setArmazenamento('Indisponível'))
    return () => { ativo = false }
  }, [])

  return (
    <div className="animate-entrada">
      <PageHeader titulo="Configurações" descricao="Preferências, metas, backup e estado do aplicativo neste aparelho." />
      <div className="flex flex-col gap-4">
        <Preferencias aoSalvar={() => setAviso('Preferências salvas.')} />
        <Metas aoSalvar={() => setAviso('Metas salvas.')} />
        <Backup aviso={setAviso} />
        <SecaoSincronizacao aviso={setAviso} />
        <Card>
          <h2 className="mb-1 font-semibold text-roxo-900">Estado do aplicativo</h2>
          <dl>
            <Linha rotulo="Conexão" valor={online ? 'Online' : 'Offline'} />
            <Linha rotulo="Aplicativo instalado" valor={instalado ? 'Sim' : 'Não (rodando no navegador)'} />
            <Linha rotulo="Armazenamento local usado" valor={armazenamento} />
            <Linha rotulo="Alterações aguardando sincronização" valor={pendentes === undefined ? '…' : String(pendentes)} />
            <Linha rotulo="Conflitos para resolver" valor={conflitos === undefined ? '…' : String(conflitos)} />
          </dl>
          <p className="mt-2 text-xs text-cinza-500">Sem sincronização ativa, seus dados ficam só neste aparelho: use o backup.</p>
        </Card>
      </div>
      <Aviso mensagem={aviso} aoFechar={() => setAviso(null)} />
    </div>
  )
}

// ------------------------------------------------------------------ preferências

function Preferencias({ aoSalvar }: { aoSalvar: () => void }) {
  const cfg = useLiveQuery(async () => ({ valor: await lerConfiguracao(repositorios.configuracao) }), [])
  const [nome, setNome] = useState('')
  const [tema, setTema] = useState<Tema>('claro')
  const [notificar, setNotificar] = useState(true)
  const [pomo, setPomo] = useState({ foco: '25', pausa: '5', longa: '15', ciclos: '4' })
  const [erro, setErro] = useState<string | null>(null)
  const [permissao, setPermissao] = useState<string>(typeof Notification === 'undefined' ? 'indisponivel' : Notification.permission)
  const carregado = useRef(false)

  useEffect(() => {
    if (!cfg || carregado.current) return
    carregado.current = true
    const c = cfg.valor
    setNome(c?.nomeExibicao ?? '')
    setTema(c?.tema ?? 'claro')
    setNotificar(c?.notificacoesLocais ?? true)
    const p = c?.pomodoro ?? CONFIG_PADRAO
    setPomo({ foco: String(p.focoMinutos), pausa: String(p.pausaMinutos), longa: String(p.pausaLongaMinutos), ciclos: String(p.ciclosAtePausaLonga) })
  }, [cfg])

  const salvar = async (e: FormEvent) => {
    e.preventDefault()
    const v = { focoMinutos: num(pomo.foco), pausaMinutos: num(pomo.pausa), pausaLongaMinutos: num(pomo.longa), ciclosAtePausaLonga: num(pomo.ciclos) }
    if (Object.values(v).some((n) => !Number.isInteger(n) || n < 1 || n > 600)) {
      setErro('Use números inteiros entre 1 e 600 nas durações e nos ciclos.')
      return
    }
    setErro(null)
    try {
      await salvarConfiguracao(repositorios.configuracao, { nomeExibicao: nome.trim() || undefined, tema, notificacoesLocais: notificar, pomodoro: v })
      definirTema(tema)
      aoSalvar()
    } catch {
      setErro('Não foi possível salvar.')
    }
  }

  return (
    <Card>
      <form noValidate onSubmit={salvar} className="flex flex-col gap-4">
        <h2 className="font-semibold text-roxo-900">Preferências</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo rotulo="Como devo te chamar?">{(p) => <Input {...p} value={nome} onChange={(e) => setNome(e.target.value)} maxLength={60} placeholder="Seu nome" />}</Campo>
          <Campo rotulo="Tema">
            {(p) => (
              <Select {...p} value={tema} onChange={(e) => { const t = e.target.value as Tema; setTema(t); definirTema(t) }}>
                <option value="claro">Claro</option><option value="escuro">Escuro</option><option value="sistema">Seguir o aparelho</option>
              </Select>
            )}
          </Campo>
        </div>
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-roxo-900">Pomodoro</legend>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Campo rotulo="Foco (min)">{(p) => <Input {...p} inputMode="numeric" value={pomo.foco} onChange={(e) => setPomo({ ...pomo, foco: e.target.value })} />}</Campo>
            <Campo rotulo="Pausa curta (min)">{(p) => <Input {...p} inputMode="numeric" value={pomo.pausa} onChange={(e) => setPomo({ ...pomo, pausa: e.target.value })} />}</Campo>
            <Campo rotulo="Pausa longa (min)">{(p) => <Input {...p} inputMode="numeric" value={pomo.longa} onChange={(e) => setPomo({ ...pomo, longa: e.target.value })} />}</Campo>
            <Campo rotulo="Focos até a pausa longa">{(p) => <Input {...p} inputMode="numeric" value={pomo.ciclos} onChange={(e) => setPomo({ ...pomo, ciclos: e.target.value })} />}</Campo>
          </div>
        </fieldset>
        <div className="flex flex-col gap-2">
          <label className="flex min-h-11 items-center gap-2 text-sm text-roxo-900">
            <input type="checkbox" className="size-4 accent-roxo-600" checked={notificar} onChange={(e) => setNotificar(e.target.checked)} /> Avisar quando uma fase do Pomodoro terminar
          </label>
          <p className="text-xs text-cinza-500">Os avisos só aparecem com o StudyFlow aberto (na tela e com som). Notificações do navegador são opcionais.</p>
          {notificar && permissao === 'default' && (
            <Button variante="suave" className="self-start" onClick={async () => setPermissao(await Notification.requestPermission())}>Permitir notificações do navegador</Button>
          )}
          {notificar && permissao === 'denied' && <p className="text-xs text-cinza-500">As notificações do navegador estão bloqueadas; o aviso na tela continua funcionando.</p>}
        </div>
        {erro && <p role="alert" className="text-sm text-rosa-400">{erro}</p>}
        <Button type="submit" className="self-start">Salvar preferências</Button>
      </form>
    </Card>
  )
}

// ------------------------------------------------------------------ metas

const metasDef = [
  { tipo: 'horas_dia', rotulo: 'Horas de estudo por dia', unidade: 'h' },
  { tipo: 'horas_semana', rotulo: 'Horas de estudo por semana', unidade: 'h' },
  { tipo: 'questoes_dia', rotulo: 'Questões por dia', unidade: '' },
  { tipo: 'revisoes_dia', rotulo: 'Revisões de flashcards por dia', unidade: '' },
] as const

function Metas({ aoSalvar }: { aoSalvar: () => void }) {
  const metas = useLiveQuery(async () => (await repositorios.meta.listar()).filter((m) => m.concursoId === null), [])
  const [valores, setValores] = useState<Record<string, string>>({})
  const [erro, setErro] = useState<string | null>(null)
  const carregado = useRef(false)

  useEffect(() => {
    if (!metas || carregado.current) return
    carregado.current = true
    setValores(Object.fromEntries(metas.map((m) => [m.tipo, String(m.valor).replace('.', ',')])))
  }, [metas])

  const salvar = async (e: FormEvent) => {
    e.preventDefault()
    const novos = metasDef.map((d) => ({ tipo: d.tipo, valor: num(valores[d.tipo] ?? '') }))
    if (novos.some((n) => !Number.isNaN(n.valor) && (n.valor <= 0 || n.valor > 1000))) {
      setErro('Cada meta precisa ser maior que zero. Deixe em branco para não ter meta.')
      return
    }
    setErro(null)
    try {
      for (const n of novos) {
        const atual = (metas ?? []).find((m) => m.tipo === n.tipo)
        if (Number.isNaN(n.valor)) { if (atual) await repositorios.meta.remover(atual.id) }
        else if (atual) { if (atual.valor !== n.valor) await repositorios.meta.atualizar(atual.id, { valor: n.valor }) }
        else await repositorios.meta.criar({ tipo: n.tipo, valor: n.valor, concursoId: null })
      }
      aoSalvar()
    } catch {
      setErro('Não foi possível salvar.')
    }
  }

  return (
    <Card>
      <form noValidate onSubmit={salvar} className="flex flex-col gap-4">
        <div>
          <h2 className="font-semibold text-roxo-900">Metas</h2>
          <p className="text-sm text-cinza-500">Deixe em branco o que não quiser acompanhar. O progresso aparece no painel inicial.</p>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {metasDef.map((d) => (
            <Campo key={d.tipo} rotulo={d.rotulo}>
              {(p) => <Input {...p} inputMode="decimal" value={valores[d.tipo] ?? ''} onChange={(e) => setValores({ ...valores, [d.tipo]: e.target.value })} />}
            </Campo>
          ))}
        </div>
        {erro && <p role="alert" className="text-sm text-rosa-400">{erro}</p>}
        <Button type="submit" className="self-start">Salvar metas</Button>
      </form>
    </Card>
  )
}

// ------------------------------------------------------------------ backup

const entidadesCsv: NomeEntidade[] = [
  'concurso', 'edital', 'disciplina', 'topico', 'aula', 'erro', 'registroQuestoes', 'baralho', 'flashcard', 'revisao',
  'sessaoEstudo', 'idioma', 'vocabulo', 'curso', 'disciplinaCurso', 'atividade', 'evento', 'meta',
]

function Backup({ aviso }: { aviso: (m: string) => void }) {
  const [csvDe, setCsvDe] = useState<NomeEntidade>('erro')
  const [analise, setAnalise] = useState<Analise | null>(null)
  const [nomeLido, setNomeLido] = useState('')
  const [substituir, setSubstituir] = useState(false)
  const [falha, setFalha] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)

  const baixarJson = async () => {
    const arq = await exportarBackup(db)
    baixarArquivo(nomeArquivo('json'), JSON.stringify(arq, null, 2), 'application/json')
    aviso(`Backup baixado (${Object.values(arq.entidades).reduce((a, l) => a + (l?.length ?? 0), 0)} registros).`)
  }
  const baixarCsv = async () => {
    const { csv, linhas } = await csvDaEntidade(db, csvDe)
    if (!linhas) { aviso('Não há registros nessa tabela para exportar.'); return }
    baixarArquivo(nomeArquivo('csv', new Date(), csvDe), csv, 'text/csv;charset=utf-8')
    aviso(`${linhas} ${linhas === 1 ? 'linha exportada' : 'linhas exportadas'}.`)
  }
  const escolherArquivo = async (arquivo: File | undefined) => {
    setAnalise(null); setFalha(null); setSubstituir(false)
    if (!arquivo) return
    if (arquivo.size > 100 * 1024 * 1024) { setFalha('O arquivo é grande demais para um backup do StudyFlow.'); return }
    try {
      setNomeLido(arquivo.name)
      setAnalise(await analisarBackup(db, await arquivo.text()))
    } catch (e) {
      setFalha(e instanceof BackupInvalido ? e.message : 'Não foi possível ler este arquivo.')
    }
  }
  const restaurar = async () => {
    if (!analise) return
    setOcupado(true)
    try {
      const r = await aplicarBackup(db, analise, { substituir })
      setAnalise(null)
      aviso(`Backup restaurado: ${r.adicionados} adicionados, ${r.substituidos} substituídos${r.deixadosDeFora ? `, ${r.deixadosDeFora} mantidos como estavam` : ''}.`)
    } catch {
      setFalha('Não foi possível restaurar. Nada foi alterado.')
    } finally {
      setOcupado(false)
    }
  }

  const t = analise?.totais
  const conflitantes = (t?.diferentes ?? 0) + (t?.excluidosAqui ?? 0)

  return (
    <Card>
      <h2 className="font-semibold text-roxo-900">Backup</h2>
      <p className="mb-4 text-sm text-cinza-500">O arquivo fica no seu aparelho; nada é enviado para a internet. Ele não contém senhas.</p>
      <div className="flex flex-col gap-5">
        <div>
          <Button onClick={() => void baixarJson()}><Download size={18} aria-hidden /> Baixar backup completo (JSON)</Button>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <Campo rotulo="Exportar uma tabela (CSV)">
            {(p) => (
              <Select {...p} value={csvDe} onChange={(e) => setCsvDe(e.target.value as NomeEntidade)}>
                {entidadesCsv.map((n) => <option key={n} value={n}>{rotuloEntidade[n]}</option>)}
              </Select>
            )}
          </Campo>
          <Button variante="suave" onClick={() => void baixarCsv()}><FileSpreadsheet size={18} aria-hidden /> Baixar CSV</Button>
        </div>
        <div className="border-t border-lilas-100 pt-4">
          <Campo rotulo="Restaurar de um backup (JSON)">
            {(p) => <input {...p} type="file" accept=".json,application/json" onChange={(e) => { void escolherArquivo(e.target.files?.[0]); e.target.value = '' }} className="block w-full text-sm text-cinza-600 file:mr-3 file:min-h-11 file:rounded-xl file:border-0 file:bg-lilas-100 file:px-4 file:text-sm file:font-medium file:text-roxo-700" />}
          </Campo>
          {falha && <p role="alert" className="mt-3 text-sm text-rosa-400">{falha}</p>}
          {analise && t && (
            <div className="mt-4 rounded-xl bg-lilas-50 p-4 text-sm" data-testid="analise-backup">
              <p className="font-medium text-roxo-900">{nomeLido}</p>
              <ul className="mt-2 flex flex-col gap-1 text-cinza-600">
                <li><strong className="text-roxo-900">{t.novos}</strong> registros novos serão adicionados.</li>
                <li><strong className="text-roxo-900">{t.iguais}</strong> já existem iguais (nada a fazer).</li>
                {t.diferentes > 0 && <li><strong className="text-roxo-900">{t.diferentes}</strong> já existem aqui com dados diferentes.</li>}
                {t.excluidosAqui > 0 && <li><strong className="text-roxo-900">{t.excluidosAqui}</strong> foram excluídos aqui depois do backup.</li>}
                {t.invalidos > 0 && <li><strong className="text-roxo-900">{t.invalidos}</strong> estão inválidos e serão ignorados.</li>}
                {analise.ignoradas.length > 0 && <li>Tabelas desconhecidas ignoradas: {analise.ignoradas.join(', ')}.</li>}
              </ul>
              {conflitantes > 0 && (
                <label className="mt-3 flex items-start gap-2 text-roxo-900">
                  <input type="checkbox" className="mt-0.5 size-4 accent-roxo-600" checked={substituir} onChange={(e) => setSubstituir(e.target.checked)} />
                  <span>Substituir pelos dados do backup os {conflitantes} que já existem ou foram excluídos aqui. Se não marcar, eles ficam como estão.</span>
                </label>
              )}
              <div className="mt-4 flex gap-2">
                <Button onClick={() => void restaurar()} disabled={ocupado || (t.novos === 0 && !(substituir && conflitantes > 0))}><Upload size={18} aria-hidden /> Restaurar</Button>
                <Button variante="fantasma" onClick={() => setAnalise(null)} disabled={ocupado}>Cancelar</Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </Card>
  )
}
