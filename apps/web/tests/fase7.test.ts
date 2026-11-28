import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { ErroAuth, renovar, revogar } from '@/auth/cognito'
import { StudyFlowDB } from '@/database/db'
import { criarRepositorios, removerComFilhos } from '@/repositories'
import { progressoPorModulo, progressoPorModuloDisciplina } from '@/services/progressoCronograma'
import { resumoDiario, resumoRevisoes } from '@/services/relatorios'
import { aplicarTema, CHAVE_TEMA, definirTema, lerTemaSalvo } from '@/services/tema'
import { manterMinha } from '@/sync/conflitos'
import { cn } from '@/utils/cn'
import { dataCurta, dataMedia, hojeISO } from '@/utils/datas'
import { novoUuid } from '@/utils/uuid'

const bancos: StudyFlowDB[] = []
afterEach(async () => {
  vi.unstubAllGlobals()
  localStorage.clear()
  document.documentElement.classList.remove('dark')
  for (const db of bancos.splice(0)) {
    db.close()
    await db.delete()
  }
})
function banco() {
  const db = new StudyFlowDB(`f7-${novoUuid()}`)
  bancos.push(db)
  return { db, repos: criarRepositorios(db) }
}

describe('tema', () => {
  it('claro e escuro mexem na classe dark; "sistema" segue o aparelho', () => {
    aplicarTema('escuro')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    aplicarTema('claro')
    expect(document.documentElement.classList.contains('dark')).toBe(false)
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    aplicarTema('sistema')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
    aplicarTema('sistema')
    expect(document.documentElement.classList.contains('dark')).toBe(false)
  })
  it('guarda a escolha, aplica na hora e volta para "claro" se o valor guardado for estranho', () => {
    expect(lerTemaSalvo()).toBe('claro')
    definirTema('escuro')
    expect(localStorage.getItem(CHAVE_TEMA)).toBe('escuro')
    expect(lerTemaSalvo()).toBe('escuro')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    localStorage.setItem(CHAVE_TEMA, 'roxo')
    expect(lerTemaSalvo()).toBe('claro')
  })
})

describe('utilitários', () => {
  it('uuid v4 válido, também sem crypto.randomUUID', () => {
    expect(novoUuid()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    const original = globalThis.crypto
    vi.stubGlobal('crypto', { getRandomValues: original.getRandomValues.bind(original) })
    const ids = new Set(Array.from({ length: 50 }, novoUuid))
    expect(ids.size).toBe(50)
    for (const id of ids) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  })
  it('datas em pt-BR e hoje no formato ISO', () => {
    expect(dataCurta('2026-11-28')).toBe('28 de nov')
    expect(dataMedia('2026-11-28')).toBe('28 de nov de 2026')
    expect(dataCurta(undefined)).toBe('')
    expect(dataMedia(undefined)).toBe('')
    expect(hojeISO()).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })
  it('cn resolve classes conflitantes do Tailwind', () => {
    expect(cn('p-2', false && 'x', 'p-4')).toBe('p-4')
  })
})

describe('progresso do cronograma por disciplina e módulo', () => {
  const aula = (_id: string, md: string, min: number, concluida: boolean) => ({ moduloDisciplinaId: md, duracaoMinutos: min, status: concluida ? 'concluida' : 'nao_iniciada' }) as never
  it('agrupa por disciplina do módulo e soma os minutos', () => {
    const r = progressoPorModuloDisciplina([aula('1', 'a', 30, true), aula('2', 'a', 30, false), aula('3', 'b', 60, true)])
    expect(r.get('a')).toMatchObject({ total: 2, concluidos: 1, percentual: 50 })
    expect(r.get('b')).toMatchObject({ total: 1, percentual: 100 })
  })
  it('módulo sem aulas fica com 0 %, e aula de disciplina desconhecida é ignorada', () => {
    const r = progressoPorModulo(
      [aula('1', 'a', 30, true), aula('2', 'fantasma', 30, true)],
      [{ id: 'a', moduloId: 'm1' }, { id: 'b', moduloId: 'm2' }],
    )
    expect(r.get('m1')).toMatchObject({ total: 1, percentual: 100 })
    expect(r.get('m2')).toMatchObject({ total: 0, percentual: 0 })
    expect(r.size).toBe(2)
  })
})

describe('relatórios: bordas', () => {
  it('revisões: lista vazia não divide por zero e notas desconhecidas são ignoradas', () => {
    expect(resumoRevisoes([])).toMatchObject({ total: 0, taxaLembranca: null })
    const r = resumoRevisoes(['bom', 'facil', 'errei', 'xyz'])
    expect(r.total).toBe(3)
    expect(r.taxaLembranca).toBeCloseTo(66.67, 1)
  })
  it('resumo diário junta sessões, questões e revisões do mesmo dia, em ordem', () => {
    const d = (dia: string) => new Date(`${dia}T12:00:00`).toISOString()
    const r = resumoDiario(
      [{ inicio: d('2026-11-02'), duracaoSegundos: 3600 }, { inicio: d('2026-11-01'), duracaoSegundos: 90 }],
      [{ data: '2026-11-02', total: 10, acertos: 7 }],
      [{ data: d('2026-11-02') }, { data: d('2026-11-02') }],
    )
    expect(r.map((l) => l.dia)).toEqual(['2026-11-01', '2026-11-02'])
    expect(r[1]).toEqual({ dia: '2026-11-02', minutos: 60, questoes: 10, acertos: 7, revisoes: 2 })
    expect(r[0].minutos).toBe(2)
  })
})

describe('isolamento entre concursos', () => {
  it('excluir um concurso inteiro não toca nos dados do outro', async () => {
    const { repos, db } = banco()
    const a = await repos.concurso.criar({ nome: 'A', instituicao: 'A' })
    const b = await repos.concurso.criar({ nome: 'B', instituicao: 'B' })
    for (const c of [a, b]) {
      const e = await repos.edital.criar({ concursoId: c.id, nome: `Edital ${c.nome}`, ordem: 0 })
      const d = await repos.disciplina.criar({ concursoId: c.id, editalId: e.id, nome: 'Português', ordem: 0 })
      await repos.topico.criar({ concursoId: c.id, editalId: e.id, disciplinaId: d.id, nome: 'Crase', ordem: 0 })
    }
    await removerComFilhos(db, 'concurso', a.id)
    expect(await repos.concurso.obter(a.id)).toBeUndefined()
    expect(await repos.topico.listarPor('concursoId', a.id)).toHaveLength(0)
    expect(await repos.edital.listarPor('concursoId', a.id)).toHaveLength(0)
    expect(await repos.concurso.obter(b.id)).toBeDefined()
    expect(await repos.edital.listarPor('concursoId', b.id)).toHaveLength(1)
    expect(await repos.disciplina.listarPor('concursoId', b.id)).toHaveLength(1)
    expect(await repos.topico.listarPor('concursoId', b.id)).toHaveLength(1)
  })
})

describe('login: redes instáveis', () => {
  const cfg = { apiBaseUrl: 'https://x.on.aws', userPoolId: 'us-east-1_x', clientId: 'cli', region: 'us-east-1' }
  it('revogar sem rede não lança erro', async () => {
    await expect(revogar('r', cfg, async () => { throw new TypeError('offline') })).resolves.toBeUndefined()
  })
  it('renovar sem rede NÃO derruba a sessão (propaga o erro de rede, não "sessão expirada")', async () => {
    const p = renovar('r', cfg, async () => { throw new TypeError('offline') })
    await expect(p).rejects.not.toMatchObject({ codigo: 'sessao_expirada' })
    await expect(p).rejects.toBeInstanceOf(ErroAuth)
  })
})

describe('conflitos: manter a minha', () => {
  it('sem pendência na fila, cria uma nova operação partindo da versão do servidor', async () => {
    const { db, repos } = banco()
    const c = await repos.concurso.criar({ nome: 'Local', instituicao: 'X' })
    await db.outbox.clear()
    await db.table('concurso').update(c.id, { version: 2, syncState: 'conflict' })
    await db.conflicts.add({ id: `concurso:${c.id}`, entity: 'concurso', recordId: c.id, local: {}, remote: { version: 5 }, detectedAt: new Date().toISOString() } as never)
    await manterMinha(db, `concurso:${c.id}`)
    const fila = await db.outbox.toArray()
    expect(fila).toHaveLength(1)
    expect(fila[0]).toMatchObject({ entity: 'concurso', recordId: c.id, op: 'upsert', baseVersion: 5 })
    expect(await db.conflicts.count()).toBe(0)
    expect((await db.table('concurso').get(c.id))?.syncState).toBe('pending')
  })
  it('conflito que não existe mais não faz nada', async () => {
    const { db } = banco()
    await expect(manterMinha(db, 'concurso:nada')).resolves.toBeUndefined()
    expect(await db.outbox.count()).toBe(0)
  })
})

/* ------------------------------------------------------------------ */
/* Guardas de segurança e custo: leem os arquivos do projeto.          */
/* ------------------------------------------------------------------ */
const raiz = path.resolve(import.meta.dirname, '../../..')
function arquivos(dir: string, exts: string[]): string[] {
  return readdirSync(dir).flatMap((n) => {
    if (n === 'node_modules' || n === 'dist' || n === '.aws-sam') return []
    const p = path.join(dir, n)
    return statSync(p).isDirectory() ? arquivos(p, exts) : exts.some((e) => p.endsWith(e)) ? [p] : []
  })
}
const ler = (...partes: string[]) => readFileSync(path.join(raiz, ...partes), 'utf8')

describe('segurança do frontend', () => {
  const fontes = arquivos(path.join(raiz, 'apps/web/src'), ['.ts', '.tsx'])
  it('não usa o SDK da AWS nem contém chaves de acesso', () => {
    expect(fontes.length).toBeGreaterThan(50)
    for (const f of fontes) {
      const t = readFileSync(f, 'utf8')
      expect(t, f).not.toMatch(/@aws-sdk|aws-sdk/)
      expect(t, f).not.toMatch(/AKIA[0-9A-Z]{16}|ASIA[0-9A-Z]{16}/)
      expect(t, f).not.toMatch(/aws_secret_access_key|secretAccessKey|SECRET_ACCESS_KEY/i)
    }
  })
  it('as únicas variáveis de ambiente lidas são as 4 públicas VITE_*', () => {
    const usadas = new Set<string>()
    for (const f of fontes) for (const m of readFileSync(f, 'utf8').matchAll(/(?:import\.meta\.env|env)\.([A-Z_]+)/g)) usadas.add(m[1])
    for (const v of usadas) expect(['VITE_API_BASE_URL', 'VITE_COGNITO_USER_POOL_ID', 'VITE_COGNITO_CLIENT_ID', 'VITE_AWS_REGION', 'DEV', 'PROD', 'MODE', 'BASE_URL', 'SSR']).toContain(v)
    const exemplo = ler('apps/web/.env.example')
    expect(exemplo.match(/^VITE_\w+=/gm)).toHaveLength(4)
    expect(exemplo).not.toMatch(/^VITE_(API|COGNITO)\w*=.+$/m) // identificadores ficam em branco no exemplo
  })
  it('senha nunca é gravada: o módulo de sessão só guarda tokens', () => {
    const semComentarios = (x: string) => x.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
    const sessao = semComentarios(ler('apps/web/src/auth/sessao.ts'))
    expect(sessao).not.toMatch(/senha|password/i)
    const cognito = ler('apps/web/src/auth/cognito.ts')
    expect(cognito).not.toMatch(/localStorage|indexedDB|db\./)
  })
  it('arquivos de segredo e de configuração local estão no .gitignore', () => {
    const gi = ler('.gitignore')
    expect(gi).toMatch(/^\.env/m)
    expect(gi).toMatch(/samconfig\.toml/)
    expect(gi).toMatch(/node_modules/)
  })
})

describe('infraestrutura: custo e privilégio mínimo (infra/template.yaml)', () => {
  const t = ler('infra/template.yaml')
  it('só usa os serviços previstos (nada pago por engano)', () => {
    const tipos = [...t.matchAll(/Type:\s*(AWS::[\w:]+)/g)].map((m) => m[1])
    expect(tipos.sort()).toEqual([
      'AWS::Cognito::UserPool', 'AWS::Cognito::UserPoolClient', 'AWS::DynamoDB::Table', 'AWS::Lambda::Permission',
      'AWS::Logs::LogGroup', 'AWS::Serverless::Function',
    ].sort())
    for (const proibido of ['ApiGateway', 'RDS', 'EC2', 'S3', 'Backup', 'Kinesis', 'WAFv2', 'SES', 'SecretsManager', 'SNS'])
      expect(tipos.some((x) => x.includes(`::${proibido}::`))).toBe(false)
  })
  it('DynamoDB provisionado 10/10, sem autoscaling, PITR e streams desligados, com proteção', () => {
    expect(t).toMatch(/BillingMode:\s*PROVISIONED/)
    expect(t.match(/(Read|Write)CapacityUnits:\s*10\b/g)).toHaveLength(2)
    expect(t).not.toMatch(/ApplicationAutoScaling|PAY_PER_REQUEST|StreamSpecification|Replica/)
    expect(t).toMatch(/PointInTimeRecoveryEnabled:\s*false/)
    expect(t).toMatch(/DeletionProtectionEnabled:\s*true/)
  })
  it('Cognito sem cadastro público e com senha forte', () => {
    expect(t).toMatch(/AllowAdminCreateUserOnly:\s*true/)
    expect(t).toMatch(/MinimumLength:\s*12/)
    expect(t).not.toMatch(/GenerateSecret:\s*true/)
  })
  it('IAM mínimo: só PutItem e Query, sem curinga em ações', () => {
    const acoes = [...t.matchAll(/dynamodb:(\w+|\*)/g)].map((m) => m[1])
    expect(new Set(acoes)).toEqual(new Set(['PutItem', 'Query']))
    expect(t).not.toMatch(/Action:\s*['"]?\*/)
    expect(t).not.toMatch(/AdministratorAccess|PowerUserAccess|FullAccess/)
  })
  it('Lambda enxuta e logs com retenção', () => {
    expect(t).toMatch(/Runtime:\s*nodejs22\.x/)
    expect(t).toMatch(/Architectures:[\s\S]*arm64/)
    expect(t).toMatch(/RetentionInDays:\s*!Ref/)
  })
})

describe('publicação (Vercel): cabeçalhos de segurança', () => {
  const vercel = JSON.parse(ler('apps/web/vercel.json')) as { headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }>; installCommand: string }
  const todos = Object.fromEntries(vercel.headers.filter((h) => h.source === '/(.*)').flatMap((h) => h.headers.map((x) => [x.key, x.value])))
  it('CSP restritiva: scripts só do próprio site, sem inline, e conexões só para o Cognito e a Function URL', () => {
    const csp = todos['Content-Security-Policy']
    expect(csp).toMatch(/default-src 'self'/)
    expect(csp).toMatch(/script-src 'self'(;|$)/)
    expect(csp).not.toMatch(/script-src[^;]*unsafe/)
    expect(csp).toMatch(/object-src 'none'/)
    expect(csp).toMatch(/frame-ancestors 'none'/)
    const conexoes = /connect-src ([^;]+)/.exec(csp)![1].split(' ')
    expect(conexoes.sort()).toEqual(["'self'", 'https://*.lambda-url.us-east-1.on.aws', 'https://cognito-idp.us-east-1.amazonaws.com'].sort())
  })
  it('demais cabeçalhos de segurança presentes e o service worker nunca fica em cache', () => {
    expect(todos['X-Content-Type-Options']).toBe('nosniff')
    expect(todos['X-Frame-Options']).toBe('DENY')
    expect(todos['Strict-Transport-Security']).toMatch(/max-age=\d+/)
    expect(todos['Permissions-Policy']).toMatch(/camera=\(\)/)
    const sw = vercel.headers.find((h) => h.source === '/sw.js')!
    expect(sw.headers).toContainEqual({ key: 'Cache-Control', value: 'no-cache' })
  })
  it('index.html não tem script inline (a CSP bloquearia)', () => {
    const html = ler('apps/web/index.html')
    for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
      expect(m[1], 'script precisa de src').toMatch(/src=/)
      expect(m[2].trim()).toBe('')
    }
  })
  it('instalação reproduzível (npm ci) a partir da raiz do monorepo', () => {
    expect(vercel.installCommand).toMatch(/npm ci/)
  })
})
