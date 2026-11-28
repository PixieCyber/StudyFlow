import { StudyFlowDB } from '@/database/db'
import { criarRepositorios } from '@/repositories'
import { criarFlashcardDeErro } from '@/services/erros'
import { diasAte, formatarDuracao, inicioDaSemana, rotuloPrazo, segundosEstudados, sequenciaDias } from '@/services/painel'
import {
  avaliar,
  ESTADO_NOVO,
  estaPendente,
  previsaoIntervalos,
  registrarRevisao,
  rotuloIntervalo,
  situacaoCartao,
  type EstadoRepeticao,
} from '@/services/sm2'
import { novoUuid } from '@/utils/uuid'

const bancos: StudyFlowDB[] = []
afterEach(async () => {
  for (const db of bancos.splice(0)) {
    db.close()
    await db.delete()
  }
})
function banco() {
  const db = new StudyFlowDB(`teste-${novoUuid()}`)
  bancos.push(db)
  return { db, repos: criarRepositorios(db) }
}

// Meio-dia local: evita que o fuso horário mude o dia nos testes.
const hoje = new Date(2026, 10, 28, 12, 0, 0)
const iso = (y: number, m: number, d: number) => new Date(y, m - 1, d).toISOString()

describe('SM-2', () => {
  it('primeiro acerto: 1 dia; segundo: 6 dias; depois multiplica pela facilidade', () => {
    const a = avaliar(ESTADO_NOVO, 'bom', hoje)
    expect(a).toMatchObject({ repeticoes: 1, intervaloDias: 1, facilidade: 2.5 })
    const b = avaliar(a, 'bom', hoje)
    expect(b).toMatchObject({ repeticoes: 2, intervaloDias: 6 })
    const c = avaliar(b, 'bom', hoje)
    expect(c).toMatchObject({ repeticoes: 3, intervaloDias: 15 }) // 6 × 2,5
  })

  it('"Fácil" aumenta a facilidade e "Difícil" diminui', () => {
    expect(avaliar(ESTADO_NOVO, 'facil', hoje).facilidade).toBe(2.6)
    expect(avaliar(ESTADO_NOVO, 'dificil', hoje).facilidade).toBe(2.36)
    expect(avaliar(ESTADO_NOVO, 'bom', hoje).facilidade).toBe(2.5)
  })

  it('"Errei" zera a sequência, volta para 1 dia e reduz a facilidade', () => {
    const maduro: EstadoRepeticao = { ...ESTADO_NOVO, repeticoes: 5, intervaloDias: 40 }
    const r = avaliar(maduro, 'errei', hoje)
    expect(r).toMatchObject({ repeticoes: 0, intervaloDias: 1, facilidade: 2.18 })
  })

  it('a facilidade nunca fica abaixo de 1,3', () => {
    let e: EstadoRepeticao = ESTADO_NOVO
    for (let i = 0; i < 20; i += 1) e = avaliar(e, 'errei', hoje)
    expect(e.facilidade).toBe(1.3)
  })

  it('o intervalo sempre cresce ao menos 1 dia após acertos (mesmo com facilidade baixa)', () => {
    const e: EstadoRepeticao = { ...ESTADO_NOVO, facilidade: 1.3, repeticoes: 2, intervaloDias: 1 }
    expect(avaliar(e, 'dificil', hoje).intervaloDias).toBeGreaterThanOrEqual(2)
  })

  it('"Fácil" nunca agenda antes de "Bom"', () => {
    const e: EstadoRepeticao = { ...ESTADO_NOVO, repeticoes: 3, intervaloDias: 10 }
    const p = previsaoIntervalos(e, hoje)
    expect(p.facil).toBeGreaterThanOrEqual(p.bom)
    expect(p.bom).toBeGreaterThanOrEqual(p.dificil)
    expect(p.dificil).toBeGreaterThan(p.errei)
  })

  it('a próxima revisão é a meia-noite local do dia calculado', () => {
    const r = avaliar(ESTADO_NOVO, 'bom', hoje)
    expect(r.proximaRevisao).toBe(iso(2026, 11, 29))
    expect(r.ultimaRevisao).toBe(hoje.toISOString())
  })

  it('não altera o estado recebido', () => {
    const antes = { ...ESTADO_NOVO }
    avaliar(ESTADO_NOVO, 'facil', hoje)
    expect(ESTADO_NOVO).toEqual(antes)
  })

  it('situação do cartão: novo, vencido, em dia', () => {
    expect(situacaoCartao(null, hoje)).toBe('novo')
    expect(situacaoCartao(iso(2026, 11, 28), hoje)).toBe('vencido')
    expect(situacaoCartao(iso(2026, 11, 20), hoje)).toBe('vencido')
    expect(situacaoCartao(iso(2026, 11, 29), hoje)).toBe('em_dia')
    expect(estaPendente(null, hoje)).toBe(true)
    expect(estaPendente(iso(2026, 11, 29), hoje)).toBe(false)
  })

  it('rótulos de intervalo', () => {
    expect(rotuloIntervalo(1)).toBe('1 dia')
    expect(rotuloIntervalo(6)).toBe('6 dias')
    expect(rotuloIntervalo(45)).toBe('2 meses')
    expect(rotuloIntervalo(400)).toBe('1,1 anos')
  })
})

describe('registrarRevisao', () => {
  it('atualiza o cartão e grava o histórico na mesma operação, com fila de sincronização', async () => {
    const { db, repos } = banco()
    const baralho = await repos.baralho.criar({ nome: 'Geral' })
    const cartao = await repos.flashcard.criar({ baralhoId: baralho.id, frente: 'P?', verso: 'R' })
    expect(cartao.proximaRevisao).toBeNull()

    await registrarRevisao(db, cartao.id, 'bom', hoje)
    await registrarRevisao(db, cartao.id, 'facil', hoje)

    const depois = await repos.flashcard.obter(cartao.id)
    expect(depois).toMatchObject({ repeticoes: 2, intervaloDias: 6, facilidade: 2.6 })
    const revisoes = (await repos.revisao.listarPor('flashcardId', cartao.id)).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    expect(revisoes).toHaveLength(2)
    expect(revisoes[0]).toMatchObject({ nota: 'bom', intervaloAnteriorDias: 0, intervaloNovoDias: 1 })
    expect(revisoes[1]).toMatchObject({ nota: 'facil', intervaloAnteriorDias: 1, intervaloNovoDias: 6 })

    const entradas = await db.outbox.toArray()
    expect(entradas.filter((e) => e.entity === 'revisao')).toHaveLength(2)
    expect(entradas.filter((e) => e.entity === 'flashcard')).toHaveLength(1) // edições do mesmo registro viram uma
  })

  it('não grava nada se o cartão não existe', async () => {
    const { db } = banco()
    await expect(registrarRevisao(db, novoUuid(), 'bom', hoje)).rejects.toThrow()
    expect(await db.table('revisao').count()).toBe(0)
  })

  it('excluir o cartão remove também o histórico dele', async () => {
    const { db, repos } = banco()
    const { removerComFilhos } = await import('@/repositories')
    const baralho = await repos.baralho.criar({ nome: 'Geral' })
    const cartao = await repos.flashcard.criar({ baralhoId: baralho.id, frente: 'P?', verso: 'R' })
    await registrarRevisao(db, cartao.id, 'bom', hoje)
    await removerComFilhos(db, 'flashcard', cartao.id)
    expect(await repos.revisao.listarPor('flashcardId', cartao.id)).toHaveLength(0)
  })

  it('um flashcard criado de um erro entra novo, pronto para estudar', async () => {
    const { db, repos } = banco()
    const concurso = await repos.concurso.criar({ nome: 'BB', instituicao: 'Banco do Brasil' })
    const erro = await repos.erro.criar({
      concursoId: concurso.id,
      enunciado: 'Quanto é 2+2?',
      motivo: 'desatencao',
      data: '2026-11-20',
    })
    const { id } = await criarFlashcardDeErro(db, erro.id)
    const cartao = await repos.flashcard.obter(id)
    expect(situacaoCartao(cartao?.proximaRevisao ?? null, hoje)).toBe('novo')
  })
})

describe('números do dashboard', () => {
  it('sequência de dias: conta até hoje, ou até ontem se hoje ainda está vazio', () => {
    expect(sequenciaDias([], '2026-11-28')).toEqual({ atual: 0, melhor: 0 })
    expect(sequenciaDias(['2026-11-26', '2026-11-27', '2026-11-28'], '2026-11-28').atual).toBe(3)
    expect(sequenciaDias(['2026-11-26', '2026-11-27'], '2026-11-28').atual).toBe(2)
    expect(sequenciaDias(['2026-11-25', '2026-11-26'], '2026-11-28').atual).toBe(0)
  })

  it('sequência de dias: melhor sequência e virada de mês', () => {
    const r = sequenciaDias(['2026-10-30', '2026-10-31', '2026-11-01', '2026-11-05', '2026-11-28'], '2026-11-28')
    expect(r).toEqual({ atual: 1, melhor: 3 })
  })

  it('semana começa na segunda', () => {
    expect(inicioDaSemana('2026-11-28')).toBe('2026-11-23') // sábado
    expect(inicioDaSemana('2026-11-23')).toBe('2026-11-23')
  })

  it('soma as sessões de hoje e da semana', () => {
    const s = (y: number, m: number, d: number, seg: number) => ({ inicio: new Date(y, m - 1, d, 10).toISOString(), duracaoSegundos: seg })
    const r = segundosEstudados([s(2026, 11, 28, 1800), s(2026, 11, 24, 3600), s(2026, 11, 22, 7200)], '2026-11-28')
    expect(r).toEqual({ hoje: 1800, semana: 5400 })
  })

  it('formata duração e prazos', () => {
    expect(formatarDuracao(1500)).toBe('25 min')
    expect(formatarDuracao(5400)).toBe('1 h 30 min')
    expect(formatarDuracao(7200)).toBe('2 h')
    expect(diasAte('2026-12-05', '2026-11-28')).toBe(7)
    expect(rotuloPrazo(0)).toBe('hoje')
    expect(rotuloPrazo(1)).toBe('amanhã')
    expect(rotuloPrazo(7)).toBe('em 7 dias')
  })
})
