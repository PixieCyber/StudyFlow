import { ArmazemMemoria } from '../../api/src/armazem'
import { processarSync } from '../../api/src/sincronizacao'
import type { RequisicaoSync } from '@studyflow/shared'
import { StudyFlowDB } from '@/database/db'
import { criarRepositorios } from '@/repositories'
import type { ChamarApi } from '@/sync/api'
import { manterMinha, usarServidor } from '@/sync/conflitos'
import { sincronizar } from '@/sync/motor'
import { novoUuid } from '@/utils/uuid'

const bancos: StudyFlowDB[] = []
afterEach(async () => {
  for (const db of bancos.splice(0)) {
    db.close()
    await db.delete()
  }
})

/** Gerador pseudoaleatório com semente: o teste é repetível. */
function prng(semente: number) {
  let s = semente >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

async function cenario(semente: number, aparelhos: number, rodadas: number) {
  const rnd = prng(semente)
  const armazem = new ArmazemMemoria()
  let relogio = 1_000_000
  const api: ChamarApi = async (req: RequisicaoSync) => processarSync('usuaria', JSON.parse(JSON.stringify(req)), armazem, (relogio += 1000))
  const disp = Array.from({ length: aparelhos }, () => {
    const db = new StudyFlowDB(`conv-${novoUuid()}`)
    bancos.push(db)
    return { db, r: criarRepositorios(db), online: true }
  })
  const ids: string[] = []

  for (let i = 0; i < rodadas; i++) {
    const d = disp[Math.floor(rnd() * disp.length)]
    const x = rnd()
    if (x < 0.3 || ids.length === 0) {
      const c = await d.r.concurso.criar({ nome: `C${i}`, instituicao: 'I' })
      ids.push(c.id)
    } else {
      const id = ids[Math.floor(rnd() * ids.length)]
      const existe = await d.r.concurso.obter(id)
      if (existe && !existe.deletedAt) {
        if (x < 0.85) await d.r.concurso.atualizar(id, { nome: `E${i}-${Math.floor(rnd() * 99)}` })
        else await d.r.concurso.remover(id)
      }
    }
    // Sincroniza só às vezes: assim os aparelhos ficam "offline" por vários passos e geram conflitos.
    if (rnd() < 0.35) await sincronizar(d.db, api)
  }
  return { disp, api, armazem, ids }
}

/** Todos sincronizam e resolvem conflitos até não sobrar nada. */
async function estabilizar(disp: Awaited<ReturnType<typeof cenario>>['disp'], api: ChamarApi) {
  let resolvidos = 0
  for (let volta = 0; volta < 12; volta++) {
    let mexeu = false
    for (const d of disp) {
      await sincronizar(d.db, api)
      for (const c of await d.db.conflicts.toArray()) {
        // Alterna as duas escolhas possíveis para exercitar ambos os caminhos.
        if (volta % 2 === 0) await usarServidor(d.db, c.id)
        else await manterMinha(d.db, c.id)
        mexeu = true
        resolvidos += 1
      }
      if ((await d.db.outbox.count()) > 0) mexeu = true
    }
    if (!mexeu) return resolvidos
  }
  throw new Error('não estabilizou em 12 voltas')
}

const foto = async (db: StudyFlowDB) =>
  (await db.table('concurso').toArray())
    .map((c) => ({ id: c.id, nome: c.nome, apagado: c.deletedAt !== null }))
    .sort((a, b) => a.id.localeCompare(b.id))

let conflitosResolvidos = 0
afterAll(() => {
  // Garante que o teste não é vazio: os cenários precisam ter produzido conflitos de verdade.
  expect(conflitosResolvidos).toBeGreaterThan(5)
})

describe('convergência com vários aparelhos (aleatório, semente fixa)', () => {
  for (const semente of [1, 7, 42, 2026]) {
    it(`semente ${semente}: 3 aparelhos acabam com os mesmos dados, sem fila nem conflito`, async () => {
      const { disp, api, armazem } = await cenario(semente, 3, 60)
      conflitosResolvidos += await estabilizar(disp, api)
      // mais uma volta completa para todos receberem o que os outros resolveram por último
      for (const d of disp) await sincronizar(d.db, api)
      for (const d of disp) await sincronizar(d.db, api)

      const [a, b, c] = await Promise.all(disp.map((d) => foto(d.db)))
      expect(b).toEqual(a)
      expect(c).toEqual(a)
      for (const d of disp) {
        expect(await d.db.outbox.count()).toBe(0)
        expect(await d.db.conflicts.count()).toBe(0)
        expect(await d.db.table('concurso').filter((x) => x.syncState !== 'synced').count()).toBe(0)
      }
      // nada foi perdido: o servidor conhece todos os registros criados
      const noServidor = await armazem.listarDesde('usuaria', 0, 10_000)
      expect(noServidor.itens.length).toBe(a.length)
    })
  }
})
