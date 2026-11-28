import { StudyFlowDB } from '@/database/db'
import { criarRepositorios, removerComFilhos } from '@/repositories'
import { mediaDe, pendentesComPrazo, progressoAtividades, situacaoPrazo, formatarNota } from '@/services/faculdade'
import { codigoVoz, ehMandarim, minutosPorSemana, registrarRevisaoVocabulo, resumoVocabulos } from '@/services/idiomas'
import { ESTADO_NOVO } from '@/services/sm2'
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
const agora = new Date(2026, 10, 28, 12)
const dia = (y: number, m: number, d: number) => new Date(y, m - 1, d).toISOString()

describe('idiomas', () => {
  it('reconhece Mandarim e escolhe a voz do navegador', () => {
    expect(ehMandarim('zh')).toBe(true)
    expect(ehMandarim('zh-CN')).toBe(true)
    expect(ehMandarim('en')).toBe(false)
    expect(codigoVoz('zh')).toBe('zh-CN')
    expect(codigoVoz('en')).toBe('en-US')
    expect(codigoVoz('pt-PT')).toBe('pt-PT')
    expect(codigoVoz('')).toBe('en-US')
    expect(codigoVoz('xx')).toBe('xx')
  })

  it('resume o vocabulário: novos, vencidos, aprendendo e dominados', () => {
    const v = (p: Partial<typeof ESTADO_NOVO>) => ({ ...ESTADO_NOVO, ...p })
    const r = resumoVocabulos([
      v({}),
      v({ proximaRevisao: dia(2026, 11, 27), intervaloDias: 6 }),
      v({ proximaRevisao: dia(2026, 12, 5), intervaloDias: 6 }),
      v({ proximaRevisao: dia(2026, 12, 25), intervaloDias: 30 }),
    ], agora)
    expect(r).toEqual({ total: 4, novos: 1, vencidos: 1, aprendendo: 2, dominados: 1, pendentes: 2 })
  })

  it('minutos por semana (segunda a domingo), da mais antiga à atual', () => {
    const s = (y: number, m: number, d: number, seg: number) => ({ inicio: new Date(y, m - 1, d, 9).toISOString(), duracaoSegundos: seg })
    const r = minutosPorSemana([s(2026, 11, 28, 1800), s(2026, 11, 24, 1800), s(2026, 11, 17, 600), s(2026, 9, 1, 9999)], 3, '2026-11-28')
    expect(r).toEqual([
      { inicio: '2026-11-09', minutos: 0 },
      { inicio: '2026-11-16', minutos: 10 },
      { inicio: '2026-11-23', minutos: 60 },
    ])
  })

  it('palavra estudada agenda a próxima revisão (SM-2) e entra na fila de sincronização', async () => {
    const { db, repos } = banco()
    const idioma = await repos.idioma.criar({ nome: 'Mandarim', codigo: 'zh' })
    const palavra = await repos.vocabulo.criar({ idiomaId: idioma.id, palavra: 'olá', traducao: 'hello', hanzi: '你好', pinyin: 'nǐ hǎo', tom: 3 })
    expect(palavra.proximaRevisao).toBeNull()
    await registrarRevisaoVocabulo(db, palavra.id, 'bom', agora)
    await registrarRevisaoVocabulo(db, palavra.id, 'facil', agora)
    expect(await repos.vocabulo.obter(palavra.id)).toMatchObject({ repeticoes: 2, intervaloDias: 6, hanzi: '你好' })
    await expect(registrarRevisaoVocabulo(db, novoUuid(), 'bom', agora)).rejects.toThrow()
  })

  it('tom do pinyin só aceita de 0 a 5', async () => {
    const { repos } = banco()
    const idioma = await repos.idioma.criar({ nome: 'Mandarim', codigo: 'zh' })
    await expect(repos.vocabulo.criar({ idiomaId: idioma.id, palavra: 'x', traducao: 'y', tom: 6 })).rejects.toThrow()
  })

  it('excluir o idioma leva vocabulário, notas e baralhos; o histórico de sessões fica', async () => {
    const { db, repos } = banco()
    const idioma = await repos.idioma.criar({ nome: 'Inglês', codigo: 'en' })
    await repos.vocabulo.criar({ idiomaId: idioma.id, palavra: 'cat', traducao: 'gato' })
    await repos.notaIdioma.criar({ idiomaId: idioma.id, tipo: 'gramatica', titulo: 'Present perfect' })
    const baralho = await repos.baralho.criar({ nome: 'Inglês', idiomaId: idioma.id })
    await repos.flashcard.criar({ baralhoId: baralho.id, frente: 'a', verso: 'b' })
    const inicio = new Date().toISOString()
    await repos.sessaoEstudo.criar({ inicio, fim: inicio, duracaoSegundos: 600, categoria: 'idioma', idiomaId: idioma.id })
    await removerComFilhos(db, 'idioma', idioma.id)
    expect(await repos.vocabulo.contar()).toBe(0)
    expect(await repos.notaIdioma.contar()).toBe(0)
    expect(await repos.baralho.contar()).toBe(0)
    expect(await repos.flashcard.contar()).toBe(0)
    expect(await repos.sessaoEstudo.contar()).toBe(1)
  })
})

describe('faculdade e cursos', () => {
  const at = (nota?: number, notaMaxima?: number, extra: { prazo?: string; titulo?: string; concluida?: boolean } = {}) => ({ tipo: 'prova' as const, concluida: false, nota, notaMaxima, ...extra })

  it('média ponderada pelo valor de cada atividade; sem nota não há média', () => {
    expect(mediaDe([])).toBeNull()
    expect(mediaDe([at(undefined, 10)])).toBeNull()
    expect(mediaDe([at(8, 10), at(4, 5)])).toBeCloseTo(8) // (8+4)/(10+5)*10
    expect(mediaDe([at(7), at(9)])).toBe(8) // sem máximo assume 10
    expect(mediaDe([at(0, 10)])).toBe(0) // nota zero é nota
    expect(formatarNota(7.456)).toBe('7,46')
    expect(formatarNota(null)).toBe('—')
  })

  it('progresso por atividades concluídas', () => {
    expect(progressoAtividades([])).toEqual({ total: 0, concluidas: 0, percentual: 0 })
    expect(progressoAtividades([at(undefined, undefined, { concluida: true }), at()]).percentual).toBe(50)
  })

  it('situação do prazo: atrasado, hoje, próximos 7 dias, futuro', () => {
    const p = (m: number, d: number) => new Date(2026, m - 1, d, 23, 0).toISOString()
    expect(situacaoPrazo(p(11, 27), '2026-11-28')).toBe('atrasado')
    expect(situacaoPrazo(p(11, 28), '2026-11-28')).toBe('hoje')
    expect(situacaoPrazo(p(11, 30), '2026-11-28')).toBe('proximo')
    expect(situacaoPrazo(p(12, 5), '2026-11-28')).toBe('proximo') // 7 dias
    expect(situacaoPrazo(p(12, 6), '2026-11-28')).toBe('futuro')
  })

  it('pendentes com prazo: só os não concluídos, do mais urgente ao mais distante', () => {
    const lista = [
      at(undefined, undefined, { prazo: dia(2026, 12, 10), titulo: 'c' }),
      at(undefined, undefined, { prazo: dia(2026, 11, 20), titulo: 'a' }),
      at(undefined, undefined, { prazo: dia(2026, 11, 25), titulo: 'feito', concluida: true }),
      at(undefined, undefined, { titulo: 'sem prazo' }),
    ]
    expect(pendentesComPrazo(lista).map((x) => x.titulo)).toEqual(['a', 'c'])
  })

  it('excluir o curso leva disciplinas, atividades e baralhos dele', async () => {
    const { db, repos } = banco()
    const curso = await repos.curso.criar({ tipo: 'graduacao', nome: 'Engenharia de Software' })
    const disc = await repos.disciplinaCurso.criar({ cursoId: curso.id, nome: 'Cálculo', materiais: [{ titulo: 'Apostila', url: 'https://exemplo.com/a.pdf' }] })
    await repos.atividade.criar({ cursoId: curso.id, disciplinaCursoId: disc.id, tipo: 'prova', titulo: 'P1', nota: 7, notaMaxima: 10 })
    await repos.baralho.criar({ nome: 'Cálculo', cursoId: curso.id })
    await removerComFilhos(db, 'curso', curso.id)
    expect(await repos.disciplinaCurso.contar()).toBe(0)
    expect(await repos.atividade.contar()).toBe(0)
    expect(await repos.baralho.contar()).toBe(0)
  })

  it('material precisa de uma URL válida', async () => {
    const { repos } = banco()
    const curso = await repos.curso.criar({ tipo: 'livre', nome: 'Curso X' })
    await expect(repos.disciplinaCurso.criar({ cursoId: curso.id, nome: 'M', materiais: [{ titulo: 'x', url: 'não é url' }] })).rejects.toThrow()
  })
})
