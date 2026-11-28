import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { TriangleAlert } from 'lucide-react'
import { lerConfigAws } from '@/aws/config'
import { definirNovaSenha, entrar, ErroAuth, revogar } from '@/auth/cognito'
import { limparSessao, lerSessao, salvarSessao } from '@/auth/sessao'
import type { ResumoSync } from '@/sync/motor'

export type FaseSync = 'ocioso' | 'sincronizando' | 'erro'
export type ResultadoEntrada = { tipo: 'ok' } | { tipo: 'nova_senha'; desafio: string }

interface Contexto {
  /** false = nenhuma variável VITE_* definida: backend não implantado, app 100% local. */
  configurada: boolean
  email: string | null
  fase: FaseSync
  erro: string | null
  ultima: string | null
  conflitos: number
  resumo: ResumoSync | null
  entrar: (email: string, senha: string) => Promise<ResultadoEntrada>
  novaSenha: (email: string, senha: string, desafio: string) => Promise<void>
  sair: () => Promise<void>
  sincronizarAgora: () => Promise<void>
}

const Ctx = createContext<Contexto | null>(null)
export function useSync(): Contexto {
  const c = useContext(Ctx)
  if (!c) throw new Error('useSync fora do SyncProvider')
  return c
}

const INTERVALO_MS = 60_000

/**
 * Executa a sincronização automática (ao entrar, a cada minuto, ao voltar a conexão/foco e depois de edições locais).
 * Sem configuração ou sem login não faz nada além de ler o localStorage. O motor e o banco são carregados sob demanda.
 */
export function SyncProvider({ children }: { children: ReactNode }) {
  const cfg = useMemo(() => lerConfigAws(), [])
  const [email, setEmail] = useState<string | null>(() => lerSessao()?.email ?? null)
  const [fase, setFase] = useState<FaseSync>('ocioso')
  const [erro, setErro] = useState<string | null>(null)
  const [ultima, setUltima] = useState<string | null>(null)
  const [conflitos, setConflitos] = useState(0)
  const [resumo, setResumo] = useState<ResumoSync | null>(null)
  const emAndamento = useRef(false)

  const rodar = useCallback(async () => {
    if (!cfg || !lerSessao() || emAndamento.current) return
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return
    emAndamento.current = true
    setFase('sincronizando')
    try {
      const [{ sincronizar }, { criarApi, ErroApi }, { db }] = await Promise.all([import('@/sync/motor'), import('@/sync/api'), import('@/database')])
      try {
        const feito = await sincronizar(db, criarApi(cfg))
        setResumo(feito)
        setErro(null)
        setFase('ocioso')
        setUltima((await db.metadados.get('syncUltima'))?.valor as string | null ?? null)
      } catch (e) {
        if (e instanceof ErroApi && e.tipo === 'nao_autorizado') {
          limparSessao()
          setEmail(null)
          setErro(e.message)
          setFase('erro')
        } else if (e instanceof ErroApi && e.tipo === 'offline') {
          setFase('ocioso') // sem rede não é erro: tudo continua guardado e segue na próxima vez
        } else {
          setErro(e instanceof ErroApi ? e.message : 'Não foi possível sincronizar agora.')
          setFase('erro')
        }
      }
    } finally {
      emAndamento.current = false
    }
  }, [cfg])

  // Contagem de conflitos ao vivo (some assim que a usuária resolve, e já aparece ao abrir o app).
  useEffect(() => {
    if (!cfg) return
    let cancelar = () => {}
    void Promise.all([import('dexie'), import('@/database')]).then(([{ liveQuery }, { db }]) => {
      const sub = liveQuery(() => db.conflicts.count()).subscribe(setConflitos)
      cancelar = () => sub.unsubscribe()
    })
    return () => cancelar()
  }, [cfg])

  // Disparos automáticos (só com login).
  useEffect(() => {
    if (!cfg || !email) return
    const inicio = window.setTimeout(() => void rodar(), 3000)
    const id = window.setInterval(() => void rodar(), INTERVALO_MS)
    const aoVoltar = () => void rodar()
    const aoVer = () => document.visibilityState === 'visible' && void rodar()
    window.addEventListener('online', aoVoltar)
    document.addEventListener('visibilitychange', aoVer)

    // Depois de uma alteração local, sincroniza em ~5 s (agrupa várias edições seguidas).
    let cancelar = () => {}
    let espera: number | undefined
    void Promise.all([import('dexie'), import('@/database')]).then(([{ liveQuery }, { db }]) => {
      let anterior = -1
      const sub = liveQuery(() => db.outbox.count()).subscribe((n) => {
        if (n > 0 && n !== anterior) { window.clearTimeout(espera); espera = window.setTimeout(() => void rodar(), 5000) }
        anterior = n
      })
      cancelar = () => sub.unsubscribe()
    })
    return () => {
      window.clearTimeout(inicio)
      window.clearTimeout(espera)
      window.clearInterval(id)
      window.removeEventListener('online', aoVoltar)
      document.removeEventListener('visibilitychange', aoVer)
      cancelar()
    }
  }, [cfg, email, rodar])

  const valor = useMemo<Contexto>(() => ({
    configurada: cfg !== null,
    email,
    fase,
    erro,
    ultima,
    conflitos,
    resumo,
    entrar: async (e, senha) => {
      if (!cfg) throw new ErroAuth('desconhecido', 'Sincronização não configurada.')
      const r = await entrar(e.trim(), senha, cfg)
      if (r.tipo === 'nova_senha') return r
      salvarSessao({ email: e.trim(), accessToken: r.tokens.accessToken, expiraEm: r.tokens.expiraEm, refreshToken: r.tokens.refreshToken })
      setEmail(e.trim())
      setErro(null)
      return { tipo: 'ok' }
    },
    novaSenha: async (e, senha, desafio) => {
      if (!cfg) return
      const r = await definirNovaSenha(e.trim(), senha, desafio, cfg)
      if (r.tipo === 'ok') {
        salvarSessao({ email: e.trim(), accessToken: r.tokens.accessToken, expiraEm: r.tokens.expiraEm, refreshToken: r.tokens.refreshToken })
        setEmail(e.trim())
        setErro(null)
      }
    },
    sair: async () => {
      const s = lerSessao()
      limparSessao() // seus dados locais e a fila de envio continuam intactos
      setEmail(null)
      setFase('ocioso')
      if (s && cfg) await revogar(s.refreshToken, cfg)
    },
    sincronizarAgora: rodar,
  }), [cfg, email, fase, erro, ultima, conflitos, resumo, rodar])

  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>
}

/** Faixa que aparece só quando há conflitos esperando uma escolha. */
export function AvisoConflitos() {
  const { conflitos } = useSync()
  if (!conflitos) return null
  return (
    <div role="status" className="flex flex-wrap items-center gap-2 bg-rosa-100 px-4 py-2 text-sm text-roxo-900">
      <TriangleAlert size={16} aria-hidden />
      <span>{conflitos === 1 ? '1 registro foi alterado em dois aparelhos.' : `${conflitos} registros foram alterados em dois aparelhos.`}</span>
      <Link to="/configuracoes#sincronizacao" className="font-medium underline">Escolher qual manter</Link>
    </div>
  )
}
