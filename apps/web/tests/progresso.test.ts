import {
  calcular,
  folhas,
  progressoConcurso,
  progressoPorDisciplina,
  progressoPorEdital,
  progressoTopico,
  statusDerivado,
  type StatusTopico,
  type TopicoBase,
} from '@/services/progresso'

let n = 0
function t(status: StatusTopico, extra: Partial<TopicoBase> = {}): TopicoBase {
  n += 1
  return { id: `t${n}`, disciplinaId: 'd1', editalId: 'e1', parentId: null, status, ...extra }
}

describe('cálculo de progresso', () => {
  it('lista vazia é 0% sem dividir por zero', () => {
    expect(calcular([])).toEqual({ concluidos: 0, total: 0, percentual: 0 })
  })

  it('conta só as folhas: assunto com subassuntos não entra na conta', () => {
    const assunto = t('concluido')
    const s1 = t('concluido', { parentId: assunto.id })
    const s2 = t('nao_iniciado', { parentId: assunto.id })
    const solto = t('concluido')
    const todos = [assunto, s1, s2, solto]
    expect(folhas(todos).map((x) => x.id)).toEqual([s1.id, s2.id, solto.id])
    expect(progressoPorDisciplina(todos).get('d1')).toEqual({ concluidos: 2, total: 3, percentual: (2 / 3) * 100 })
  })

  it('"Revisar" conta como estudado; "Em andamento" não', () => {
    expect(calcular([t('revisar'), t('em_andamento')]).concluidos).toBe(1)
  })

  it('progresso por subtópico e por assunto', () => {
    const assunto = t('nao_iniciado')
    const s1 = t('concluido', { parentId: assunto.id })
    const s2 = t('nao_iniciado', { parentId: assunto.id })
    const todos = [assunto, s1, s2]
    expect(progressoTopico(s1, todos).percentual).toBe(100)
    expect(progressoTopico(s2, todos).percentual).toBe(0)
    expect(progressoTopico(assunto, todos).percentual).toBe(50)
  })

  it('status do assunto é derivado dos subassuntos', () => {
    const a = t('nao_iniciado')
    expect(statusDerivado(a, [a, t('nao_iniciado', { parentId: a.id })])).toBe('nao_iniciado')
    expect(statusDerivado(a, [a, t('concluido', { parentId: a.id }), t('nao_iniciado', { parentId: a.id })])).toBe('em_andamento')
    expect(statusDerivado(a, [a, t('concluido', { parentId: a.id }), t('revisar', { parentId: a.id })])).toBe('revisar')
    expect(statusDerivado(a, [a, t('concluido', { parentId: a.id })])).toBe('concluido')
  })

  it('progresso de um edital não mistura com outro', () => {
    const todos = [t('concluido', { editalId: 'e1' }), t('nao_iniciado', { editalId: 'e2', disciplinaId: 'd2' })]
    const mapa = progressoPorEdital(todos)
    expect(mapa.get('e1')?.percentual).toBe(100)
    expect(mapa.get('e2')?.percentual).toBe(0)
  })

  it('progresso do concurso = média dos editais com conteúdo', () => {
    const r = progressoConcurso([
      { concluidos: 10, total: 10, percentual: 100 },
      { concluidos: 1, total: 4, percentual: 25 },
      { concluidos: 0, total: 0, percentual: 0 }, // edital vazio não puxa a média para baixo
    ])
    expect(r).toEqual({ percentual: 62.5, editaisComConteudo: 2 })
    expect(progressoConcurso([]).percentual).toBe(0)
  })
})
