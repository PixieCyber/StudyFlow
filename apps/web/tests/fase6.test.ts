import { ArmazemMemoria } from '../../api/src/armazem'
import { processarSync } from '../../api/src/sincronizacao'
import type { RequisicaoSync } from '@studyflow/shared'
import { lerConfigAws } from '@/aws/config'
import { definirNovaSenha, entrar, ErroAuth, renovar } from '@/auth/cognito'
import { lerSessao, limparSessao, salvarSessao, tokenValido } from '@/auth/sessao'
import { StudyFlowDB } from '@/database/db'
import { criarRepositorios } from '@/repositories'
import { criarApi, ErroApi, type ChamarApi } from '@/sync/api'
import { diferencas, manterMinha, usarServidor } from '@/sync/conflitos'
import { sincronizar } from '@/sync/motor'
import { novoUuid } from '@/utils/uuid'

const bancos: StudyFlowDB[] = []
afterEach(async () => {
  for (const db of bancos.splice(0)) {
    db.close()
    await db.delete()
  }
})

/** Um "servidor" em memória compartilhado por vários aparelhos (cada um com seu IndexedDB). */
function nuvem() {
  const armazem = new ArmazemMemoria()
  let relogio = 1_000_000
  const api: ChamarApi = async (req: RequisicaoSync) => processarSync('usuaria', JSON.parse(JSON.stringify(req)), armazem, (relogio += 1000))
  return { armazem, api }
}
function aparelho() {
  const db = new StudyFlowDB(`sync-${novoUuid()}`)
  bancos.push(db)
  return { db, r: criarRepositorios(db) }
}
const novoConcurso = (nome: string) => ({ nome, instituicao: 'Banco do Brasil' })

describe('sincronização entre aparelhos', () => {
  it('criar num aparelho aparece no outro, já sincronizado', async () => {
    const { api } = nuvem()
    const A = aparelho(), B = aparelho()
    const c = await A.r.concurso.criar(novoConcurso('BB'))
    expect(c.syncState).toBe('pending')
    const resumo = await sincronizar(A.db, api)
    expect(resumo.enviados).toBe(1)
    expect(await A.db.outbox.count()).toBe(0)
    expect(await A.db.table('concurso').get(c.id)).toMatchObject({ version: 1, syncState: 'synced' })

    await sincronizar(B.db, api)
    expect(await B.db.table('concurso').get(c.id)).toMatchObject({ nome: 'BB', version: 1, syncState: 'synced', deviceId: c.deviceId })
    expect(await B.db.outbox.count()).toBe(0) // receber não gera fila de envio
  })

  it('edição e exclusão (tombstone) se propagam', async () => {
    const { api } = nuvem()
    const A = aparelho(), B = aparelho()
    const c = await A.r.concurso.criar(novoConcurso('BB'))
    await sincronizar(A.db, api)
    await sincronizar(B.db, api)

    await B.r.concurso.atualizar(c.id, { nome: 'BB 2026' })
    await sincronizar(B.db, api)
    await sincronizar(A.db, api)
    expect(await A.db.table('concurso').get(c.id)).toMatchObject({ nome: 'BB 2026', version: 2, syncState: 'synced' })

    await A.r.concurso.remover(c.id)
    await sincronizar(A.db, api)
    await sincronizar(B.db, api)
    expect(await B.r.concurso.obter(c.id)).toBeUndefined() // some das telas
    expect(await B.db.table('concurso').get(c.id)).toMatchObject({ version: 3, deletedAt: expect.any(String) })
  })

  it('edição simultânea vira conflito: nada é sobrescrito e a usuária escolhe', async () => {
    const { api, armazem } = nuvem()
    const A = aparelho(), B = aparelho()
    const c = await A.r.concurso.criar(novoConcurso('Original'))
    await sincronizar(A.db, api)
    await sincronizar(B.db, api)

    await A.r.concurso.atualizar(c.id, { nome: 'Versão da A' })
    await B.r.concurso.atualizar(c.id, { nome: 'Versão da B' })
    await sincronizar(A.db, api)
    const rb = await sincronizar(B.db, api)
    expect(rb.conflitos).toBe(1)

    // servidor intacto (versão da A) e local da B intacto
    expect([...armazem.dados.values()][0].registro.nome).toBe('Versão da A')
    expect(await B.db.table('concurso').get(c.id)).toMatchObject({ nome: 'Versão da B', syncState: 'conflict' })
    const conflito = (await B.db.conflicts.toArray())[0]
    expect(diferencas(conflito)).toEqual([{ campo: 'nome', local: 'Versão da B', remoto: 'Versão da A' }])

    // nova rodada não reenvia nem apaga o conflito
    expect((await sincronizar(B.db, api)).enviados).toBe(0)
    expect(await B.db.conflicts.count()).toBe(1)

    // escolha 1: usar o servidor
    await usarServidor(B.db, conflito.id)
    expect(await B.db.table('concurso').get(c.id)).toMatchObject({ nome: 'Versão da A', version: 2, syncState: 'synced' })
    expect(await B.db.outbox.count()).toBe(0)
    expect(await B.db.conflicts.count()).toBe(0)
  })

  it('"manter a minha" reenvia partindo da versão do servidor e vence de forma explícita', async () => {
    const { api, armazem } = nuvem()
    const A = aparelho(), B = aparelho()
    const c = await A.r.concurso.criar(novoConcurso('Original'))
    await sincronizar(A.db, api)
    await sincronizar(B.db, api)
    await A.r.concurso.atualizar(c.id, { nome: 'Versão da A' })
    await B.r.concurso.atualizar(c.id, { nome: 'Versão da B' })
    await sincronizar(A.db, api)
    await sincronizar(B.db, api)

    await manterMinha(B.db, (await B.db.conflicts.toArray())[0].id)
    expect(await B.db.conflicts.count()).toBe(0)
    const rb = await sincronizar(B.db, api)
    expect(rb).toMatchObject({ enviados: 1, conflitos: 0 })
    expect([...armazem.dados.values()][0]).toMatchObject({ version: 3, registro: { nome: 'Versão da B' } })
    await sincronizar(A.db, api)
    expect(await A.db.table('concurso').get(c.id)).toMatchObject({ nome: 'Versão da B', version: 3 })
  })

  it('conflito com exclusão remota: mostra "excluído" como diferença', async () => {
    const { api } = nuvem()
    const A = aparelho(), B = aparelho()
    const c = await A.r.concurso.criar(novoConcurso('X'))
    await sincronizar(A.db, api)
    await sincronizar(B.db, api)
    await A.r.concurso.remover(c.id)
    await sincronizar(A.db, api)
    await B.r.concurso.atualizar(c.id, { nome: 'Editei' })
    await sincronizar(B.db, api)
    const d = diferencas((await B.db.conflicts.toArray())[0])
    expect(d.some((x) => x.campo === 'excluído' && x.local === false && x.remoto === true)).toBe(true)
  })

  it('reenvio depois de falha de rede é seguro (resposta perdida = duplicado, sem versão extra)', async () => {
    const { api, armazem } = nuvem()
    const A = aparelho()
    const c = await A.r.concurso.criar(novoConcurso('BB'))
    let perder = true
    const instavel: ChamarApi = async (req) => {
      const r = await api(req)
      if (perder && req.operacoes.length) { perder = false; throw new ErroApi('offline', 'caiu') }
      return r
    }
    await expect(sincronizar(A.db, instavel)).rejects.toThrow('caiu')
    expect(await A.db.outbox.count()).toBe(1) // continua na fila
    expect([...armazem.dados.values()][0].version).toBe(1) // o servidor já tinha aplicado
    const r = await sincronizar(A.db, instavel)
    expect(r.enviados).toBe(1)
    expect([...armazem.dados.values()][0].version).toBe(1)
    expect(await A.db.table('concurso').get(c.id)).toMatchObject({ version: 1, syncState: 'synced' })
  })

  it('edição durante o envio não se perde: parte da versão nova e é enviada na mesma rodada', async () => {
    const { api, armazem } = nuvem()
    const A = aparelho()
    const c = await A.r.concurso.criar(novoConcurso('v1'))
    let editou = false
    const comEdicao: ChamarApi = async (req) => {
      const r = await api(req)
      if (!editou && req.operacoes.length) { editou = true; await A.r.concurso.atualizar(c.id, { nome: 'v2' }) }
      return r
    }
    const resumo = await sincronizar(A.db, comEdicao)
    expect(resumo.enviados).toBe(2)
    expect(resumo.conflitos).toBe(0) // a 2ª edição usou a versão 1 recém-criada como base, sem falso conflito
    expect([...armazem.dados.values()][0]).toMatchObject({ version: 2, registro: { nome: 'v2' } })
    expect(await A.db.table('concurso').get(c.id)).toMatchObject({ nome: 'v2', version: 2, syncState: 'synced' })
    expect(await A.db.outbox.count()).toBe(0)
  })

  it('registro recusado pelo servidor fica em "error", não trava os outros e volta à fila ao ser editado', async () => {
    const { api } = nuvem()
    const A = aparelho()
    const ruim = await A.r.concurso.criar(novoConcurso('ruim'))
    const bom = await A.r.concurso.criar(novoConcurso('bom'))
    const recusa: ChamarApi = async (req) => {
      const r = await api({ ...req, operacoes: req.operacoes.filter((o) => o.recordId !== ruim.id) })
      return { ...r, resultados: [...r.resultados, ...req.operacoes.filter((o) => o.recordId === ruim.id).map((o) => ({ opId: o.opId, status: 'invalido' as const, motivo: 'dados_invalidos' }))] }
    }
    const resumo = await sincronizar(A.db, recusa)
    expect(resumo).toMatchObject({ enviados: 1, invalidos: 1 })
    expect(await A.db.table('concurso').get(ruim.id)).toMatchObject({ syncState: 'error' })
    expect(await A.db.table('concurso').get(bom.id)).toMatchObject({ syncState: 'synced' })
    expect((await sincronizar(A.db, recusa)).invalidos).toBe(0) // não fica tentando em loop

    await A.r.concurso.atualizar(ruim.id, { nome: 'corrigido' })
    expect((await A.db.outbox.toArray())[0]).toMatchObject({ attempts: 0, nextAttemptAt: 0 })
    expect((await sincronizar(A.db, api)).enviados).toBe(1)
  })

  it('volume maior que um lote: envia e recebe tudo, em páginas', async () => {
    const { api, armazem } = nuvem()
    const A = aparelho(), B = aparelho()
    for (let i = 0; i < 125; i++) await A.r.concurso.criar(novoConcurso(`C${i}`))
    const r = await sincronizar(A.db, api)
    expect(r.enviados).toBe(125)
    expect(armazem.dados.size).toBe(125)
    const rb = await sincronizar(B.db, api)
    expect(rb.recebidos).toBe(125)
    expect(await B.db.table('concurso').count()).toBe(125)
    // segunda rodada sem novidades não retrabalha nada (a sobreposição do cursor só relê)
    expect(await sincronizar(B.db, api)).toMatchObject({ enviados: 0, recebidos: 0 })
  })

  it('registro vivo no servidor apagado localmente durante o envio recebe tombstone (não ressuscita)', async () => {
    const { api, armazem } = nuvem()
    const A = aparelho()
    const c = await A.r.concurso.criar(novoConcurso('efêmero'))
    let apagou = false
    const comRemocao: ChamarApi = async (req) => {
      const r = await api(req)
      if (!apagou && req.operacoes.length) { apagou = true; await A.r.concurso.remover(c.id) }
      return r
    }
    await sincronizar(A.db, comRemocao)
    await sincronizar(A.db, api)
    expect([...armazem.dados.values()][0].registro.deletedAt).toEqual(expect.any(String))
    expect(await A.r.concurso.obter(c.id)).toBeUndefined()
  })

  it('dado remoto que o app não sabe ler é ignorado', async () => {
    const A = aparelho()
    const id = novoUuid()
    const api: ChamarApi = async () => ({ resultados: [], cursor: 5, temMais: false, mudancas: [{ entity: 'concurso', id, version: 1, seq: 5, registro: { id, nome: '', createdAt: 'x' } }] })
    expect((await sincronizar(A.db, api)).recebidos).toBe(0)
    expect(await A.db.table('concurso').count()).toBe(0)
  })
})

// ------------------------------------------------------------------ Cognito, sessão, API, config

const cfg = { apiBaseUrl: 'https://abc.lambda-url.us-east-1.on.aws', userPoolId: 'us-east-1_x', clientId: 'cli', region: 'us-east-1' }
const resp = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status })
const tokens = { AuthenticationResult: { AccessToken: 'acc', RefreshToken: 'ref', ExpiresIn: 3600 } }

describe('Cognito e sessão', () => {
  beforeEach(() => limparSessao())

  it('config só vale com as 4 variáveis e URL https (ou localhost)', () => {
    const env = { VITE_API_BASE_URL: 'https://x.on.aws/', VITE_COGNITO_USER_POOL_ID: 'p', VITE_COGNITO_CLIENT_ID: 'c', VITE_AWS_REGION: 'us-east-1' }
    expect(lerConfigAws(env)).toMatchObject({ apiBaseUrl: 'https://x.on.aws' })
    expect(lerConfigAws({ ...env, VITE_COGNITO_CLIENT_ID: '' })).toBeNull()
    expect(lerConfigAws({ ...env, VITE_API_BASE_URL: 'http://evil.example' })).toBeNull()
    expect(lerConfigAws({ ...env, VITE_API_BASE_URL: 'http://localhost:3000' })).not.toBeNull()
    expect(lerConfigAws({})).toBeNull()
  })

  it('login manda e-mail/senha só ao Cognito, devolve tokens e não grava a senha em lugar nenhum', async () => {
    const f = vi.fn(async () => resp(tokens)) as unknown as typeof fetch
    const r = await entrar('eu@x.com', 'SenhaSecreta123', cfg, f, 1000)
    expect(r).toMatchObject({ tipo: 'ok', tokens: { accessToken: 'acc', refreshToken: 'ref', expiraEm: 1000 + 3_600_000 } })
    const [url, init] = (f as unknown as { mock: { calls: Array<[string, RequestInit]> } }).mock.calls[0]
    expect(url).toBe('https://cognito-idp.us-east-1.amazonaws.com/')
    expect((init.headers as Record<string, string>)['x-amz-target']).toContain('InitiateAuth')
    salvarSessao({ email: 'eu@x.com', accessToken: 'acc', refreshToken: 'ref', expiraEm: 1 })
    expect(JSON.stringify(localStorage)).not.toContain('SenhaSecreta123')
  })

  it('primeiro acesso: desafio de nova senha e conclusão', async () => {
    const f1 = (async () => resp({ ChallengeName: 'NEW_PASSWORD_REQUIRED', Session: 'sess' })) as unknown as typeof fetch
    expect(await entrar('eu@x.com', 'temp', cfg, f1)).toEqual({ tipo: 'nova_senha', desafio: 'sess' })
    const f2 = vi.fn(async () => resp(tokens)) as unknown as typeof fetch
    expect(await definirNovaSenha('eu@x.com', 'NovaSenhaForte123', 'sess', cfg, f2)).toMatchObject({ tipo: 'ok' })
    const corpo = JSON.parse((f2 as unknown as { mock: { calls: Array<[string, RequestInit]> } }).mock.calls[0][1].body as string)
    expect(corpo).toMatchObject({ ChallengeName: 'NEW_PASSWORD_REQUIRED', Session: 'sess' })
  })

  it('erros viram mensagens em português, sem vazar o texto do servidor', async () => {
    const f = (async () => resp({ __type: 'com.amazonaws#NotAuthorizedException', message: 'Incorrect username or password.' }, 400)) as unknown as typeof fetch
    await expect(entrar('a', 'b', cfg, f)).rejects.toMatchObject({ codigo: 'credenciais', message: 'E-mail ou senha incorretos.' })
    const fraca = (async () => resp({ __type: 'InvalidPasswordException' }, 400)) as unknown as typeof fetch
    await expect(definirNovaSenha('a', 'b', 's', cfg, fraca)).rejects.toMatchObject({ codigo: 'senha_fraca' })
    const sem = (async () => { throw new TypeError('Failed to fetch') }) as unknown as typeof fetch
    await expect(entrar('a', 'b', cfg, sem)).rejects.toMatchObject({ codigo: 'offline' })
  })

  it('token: usa o salvo se ainda vale, renova se vai vencer, mantém sessão sem rede e apaga se o refresh foi revogado', async () => {
    salvarSessao({ email: 'e', accessToken: 'velho', refreshToken: 'ref', expiraEm: 10_000_000 })
    const nunca = vi.fn() as unknown as typeof fetch
    expect(await tokenValido(cfg, nunca, 1000)).toBe('velho')
    expect(nunca).not.toHaveBeenCalled()

    const renova = (async () => resp({ AuthenticationResult: { AccessToken: 'novo', ExpiresIn: 3600 } })) as unknown as typeof fetch
    expect(await tokenValido(cfg, renova, 9_990_000)).toBe('novo')
    expect(lerSessao()).toMatchObject({ accessToken: 'novo', refreshToken: 'ref' }) // refresh token preservado

    const semRede = (async () => { throw new TypeError('x') }) as unknown as typeof fetch
    await expect(tokenValido(cfg, semRede, 99_999_999_999)).rejects.toBeInstanceOf(ErroAuth)
    expect(lerSessao()).not.toBeNull()

    const revogado = (async () => resp({ __type: 'NotAuthorizedException' }, 400)) as unknown as typeof fetch
    expect(await tokenValido(cfg, revogado, 99_999_999_999)).toBeNull()
    expect(lerSessao()).toBeNull()
    await expect(renovar('r', cfg, revogado)).rejects.toMatchObject({ codigo: 'sessao_expirada' })
  })

  it('API: manda o Bearer, mapeia status e nunca chama sem sessão', async () => {
    const f = vi.fn(async () => resp({ resultados: [] })) as unknown as typeof fetch
    const api = criarApi(cfg, f, async () => 'tok')
    await api({ deviceId: novoUuid(), operacoes: [] })
    const [url, init] = (f as unknown as { mock: { calls: Array<[string, RequestInit]> } }).mock.calls[0]
    expect(url).toBe('https://abc.lambda-url.us-east-1.on.aws/sync')
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer tok')

    const req = { deviceId: novoUuid(), operacoes: [] }
    await expect(criarApi(cfg, f, async () => null)(req)).rejects.toMatchObject({ tipo: 'nao_autorizado' })
    for (const [status, tipo] of [[401, 'nao_autorizado'], [403, 'nao_autorizado'], [503, 'ocupado'], [500, 'servidor']] as const) {
      const g = (async () => resp({}, status)) as unknown as typeof fetch
      await expect(criarApi(cfg, g, async () => 'tok')(req)).rejects.toMatchObject({ tipo })
    }
    const sem = (async () => { throw new TypeError('x') }) as unknown as typeof fetch
    await expect(criarApi(cfg, sem, async () => 'tok')(req)).rejects.toMatchObject({ tipo: 'offline' })
  })
})
