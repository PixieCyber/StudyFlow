import { useLiveQuery } from 'dexie-react-hooks'
import { Cloud, CloudOff, RefreshCw } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { ErroAuth } from '@/auth/cognito'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Campo, Input } from '@/components/ui/Field'
import { db } from '@/database'
import { diferencas, manterMinha, usarServidor } from '@/sync/conflitos'
import { rotuloEntidade } from '@/services/backup'
import { useSync } from './SyncContext'

const mostrar = (v: unknown) => (v === undefined || v === null || v === '' ? '—' : typeof v === 'object' ? JSON.stringify(v) : typeof v === 'boolean' ? (v ? 'Sim' : 'Não') : String(v))
const quando = (iso: string | null) => (iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'ainda não')

export function SecaoSincronizacao({ aviso }: { aviso: (m: string) => void }) {
  const s = useSync()
  const pendentes = useLiveQuery(() => db.outbox.count(), [])
  const comErro = useLiveQuery(() => db.outbox.filter((e) => e.lastError !== null).count(), [])
  const lista = useLiveQuery(() => db.conflicts.toArray(), [])
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [novaSenha, setNovaSenha] = useState('')
  const [desafio, setDesafio] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)

  const executar = async (acao: () => Promise<void>) => {
    setErro(null)
    setOcupado(true)
    try {
      await acao()
    } catch (e) {
      setErro(e instanceof ErroAuth ? e.message : 'Não foi possível concluir. Tente de novo.')
    } finally {
      setOcupado(false)
    }
  }

  const aoEntrar = (ev: FormEvent) => {
    ev.preventDefault()
    if (!email.trim() || !senha) return setErro('Informe e-mail e senha.')
    void executar(async () => {
      const r = await s.entrar(email, senha)
      if (r.tipo === 'nova_senha') setDesafio(r.desafio)
      else { setSenha(''); aviso('Conectado. A sincronização começou.') }
    })
  }
  const aoDefinirSenha = (ev: FormEvent) => {
    ev.preventDefault()
    if (novaSenha.length < 12) return setErro('A senha precisa ter pelo menos 12 caracteres.')
    void executar(async () => {
      await s.novaSenha(email, novaSenha, desafio!)
      setDesafio(null); setSenha(''); setNovaSenha('')
      aviso('Senha definida e conectado.')
    })
  }

  return (
    <Card>
      <h2 id="sincronizacao" className="mb-1 flex items-center gap-2 font-semibold text-roxo-900">{s.email ? <Cloud size={18} aria-hidden /> : <CloudOff size={18} aria-hidden />} Sincronização entre aparelhos</h2>

      {!s.configurada && (
        <p className="text-sm text-cinza-600">
          Desativada: este aplicativo ainda não está ligado a um backend na AWS (nenhuma configuração <code>VITE_*</code> definida).
          Tudo funciona normalmente neste aparelho, sem internet. Enquanto isso, o backup acima é a sua proteção.
        </p>
      )}

      {s.configurada && !s.email && !desafio && (
        <form noValidate onSubmit={aoEntrar} className="flex max-w-md flex-col gap-3">
          <p className="text-sm text-cinza-600">Entre com a sua conta pessoal para sincronizar. Não há cadastro público.</p>
          <Campo rotulo="E-mail">{(p) => <Input {...p} type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />}</Campo>
          <Campo rotulo="Senha">{(p) => <Input {...p} type="password" autoComplete="current-password" value={senha} onChange={(e) => setSenha(e.target.value)} />}</Campo>
          {(erro ?? s.erro) && <p role="alert" className="text-sm text-rosa-400">{erro ?? s.erro}</p>}
          <Button type="submit" className="self-start" disabled={ocupado}>Entrar</Button>
        </form>
      )}

      {s.configurada && !s.email && desafio && (
        <form noValidate onSubmit={aoDefinirSenha} className="flex max-w-md flex-col gap-3">
          <p className="text-sm text-cinza-600">Primeiro acesso: escolha uma senha nova (mínimo de 12 caracteres, com maiúscula, minúscula e número).</p>
          <Campo rotulo="Nova senha">{(p) => <Input {...p} type="password" autoComplete="new-password" value={novaSenha} onChange={(e) => setNovaSenha(e.target.value)} />}</Campo>
          {erro && <p role="alert" className="text-sm text-rosa-400">{erro}</p>}
          <Button type="submit" className="self-start" disabled={ocupado}>Definir senha e entrar</Button>
        </form>
      )}

      {s.configurada && s.email && (
        <>
          <dl className="text-sm">
            <div className="flex justify-between gap-3 border-b border-lilas-100 py-2"><dt className="text-cinza-600">Conta</dt><dd className="text-roxo-900">{s.email}</dd></div>
            <div className="flex justify-between gap-3 border-b border-lilas-100 py-2"><dt className="text-cinza-600">Última sincronização</dt><dd className="text-roxo-900">{quando(s.ultima)}</dd></div>
            <div className="flex justify-between gap-3 border-b border-lilas-100 py-2"><dt className="text-cinza-600">Aguardando envio</dt><dd className="text-roxo-900">{pendentes ?? '…'}</dd></div>
            {!!comErro && <div className="flex justify-between gap-3 border-b border-lilas-100 py-2"><dt className="text-cinza-600">Recusados pelo servidor</dt><dd className="text-roxo-900">{comErro}</dd></div>}
          </dl>
          {s.erro && <p role="alert" className="mt-2 text-sm text-rosa-400">{s.erro}</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variante="suave" onClick={() => void s.sincronizarAgora()} disabled={s.fase === 'sincronizando'}><RefreshCw size={16} aria-hidden className={s.fase === 'sincronizando' ? 'animate-spin' : ''} /> {s.fase === 'sincronizando' ? 'Sincronizando…' : 'Sincronizar agora'}</Button>
            <Button variante="fantasma" onClick={() => void s.sair()}>Sair desta conta</Button>
          </div>
          <p className="mt-2 text-xs text-cinza-500">Sair não apaga nada: seus dados e as alterações pendentes continuam neste aparelho.</p>
        </>
      )}

      {!!lista?.length && (
        <div className="mt-5">
          <h3 className="mb-1 font-medium text-roxo-900">Conflitos para resolver ({lista.length})</h3>
          <p className="mb-3 text-sm text-cinza-600">O mesmo item foi alterado em dois aparelhos. Nada foi sobrescrito: escolha qual versão manter.</p>
          <ul className="flex flex-col gap-3">
            {lista.map((c) => {
              const dif = diferencas(c)
              const titulo = mostrar((c.local as Record<string, unknown>).nome ?? (c.local as Record<string, unknown>).titulo ?? (c.local as Record<string, unknown>).palavra ?? (c.local as Record<string, unknown>).enunciado ?? c.recordId.slice(0, 8))
              return (
                <li key={c.id} className="rounded-xl border border-rosa-200 bg-rosa-50 p-3">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-roxo-900"><Badge tom="rosa">{rotuloEntidade[c.entity]}</Badge> {titulo}</p>
                  <ul className="mt-2 flex flex-col gap-1.5 text-sm">
                    {dif.length ? dif.map((d) => (
                      <li key={d.campo} className="grid gap-x-3 sm:grid-cols-[8rem_1fr_1fr]">
                        <span className="font-medium text-roxo-900">{d.campo}</span>
                        <span className="break-words text-cinza-600"><span className="text-xs text-cinza-500">Este aparelho: </span>{mostrar(d.local)}</span>
                        <span className="break-words text-cinza-600"><span className="text-xs text-cinza-500">Servidor: </span>{mostrar(d.remoto)}</span>
                      </li>
                    )) : <li className="text-cinza-500">As versões têm o mesmo conteúdo; só o controle interno difere.</li>}
                  </ul>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button variante="suave" className="min-h-10" onClick={() => void manterMinha(db, c.id).then(() => { aviso('Sua versão será enviada.'); void s.sincronizarAgora() })}>Manter a deste aparelho</Button>
                    <Button variante="fantasma" className="min-h-10" onClick={() => void usarServidor(db, c.id).then(() => aviso('Versão do servidor aplicada.'))}>Usar a do servidor</Button>
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </Card>
  )
}
