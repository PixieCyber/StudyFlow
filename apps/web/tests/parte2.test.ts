import { StudyFlowDB } from '@/database/db'
import { criarRepositorios } from '@/repositories'
import { criarAulasEmLote, duplicarCronograma, duplicarModulo } from '@/services/cronograma'
import { desempenhoPor, evolucaoSemanal, noPeriodo, resumir, taxaErroMensal } from '@/services/desempenho'
import { criarFlashcardDeErro, indicadoresErros } from '@/services/erros'
import { progressoAulas, progressoPorModulo } from '@/services/progressoCronograma'
import { novoUuid } from '@/utils/uuid'

const bancos: StudyFlowDB[] = []
afterEach(async () => {
  for (const db of bancos.splice(0)) {
    db.close()
    await db.delete()
  }
})
async function banco() {
  const db = new StudyFlowDB(`teste-${novoUuid()}`)
  bancos.push(db)
  const repos = criarRepositorios(db)
  const concurso = await repos.concurso.criar({ nome: 'BB', instituicao: 'Banco do Brasil', banca: 'Cesgranrio' })
  return { db, repos, concurso }
}

describe('progresso do cronograma', () => {
  it('conta aulas concluídas e soma horas', () => {
    const p = progressoAulas([
      { moduloDisciplinaId: 'a', status: 'concluida', duracaoMinutos: 60 },
      { moduloDisciplinaId: 'a', status: 'em_andamento', duracaoMinutos: 30 },
      { moduloDisciplinaId: 'b', status: 'nao_iniciada' },
      { moduloDisciplinaId: 'b', status: 'concluida', duracaoMinutos: 45 },
    ])
    expect(p).toEqual({ total: 4, concluidos: 2, percentual: 50, minutosPrevistos: 135, minutosConcluidos: 105 })
    expect(progressoAulas([]).percentual).toBe(0)
  })

  it('agrupa por módulo, incluindo módulos sem aulas', () => {
    const mapa = progressoPorModulo(
      [{ moduloDisciplinaId: 'md1', status: 'concluida' }],
      [{ id: 'md1', moduloId: 'B1' }, { id: 'md2', moduloId: 'B2' }],
    )
    expect(mapa.get('B1')?.percentual).toBe(100)
    expect(mapa.get('B2')).toMatchObject({ total: 0, percentual: 0 })
  })
})

describe('cronogramas: duplicação e aulas em lote', () => {
  it('cria aulas em lote, duplica módulo e cronograma com aulas zeradas', async () => {
    const { db, repos, concurso } = await banco()
    const cron = await repos.cronograma.criar({ concursoId: concurso.id, nome: 'Cronograma 2026' })
    const b1 = await repos.modulo.criar({ concursoId: concurso.id, cronogramaId: cron.id, nome: 'B1', ordem: 0, cargaHorariaHoras: 40 })
    const md = await repos.moduloDisciplina.criar({ concursoId: concurso.id, moduloId: b1.id, nome: 'Português', ordem: 0 })
    expect(await criarAulasEmLote(db, { concursoId: concurso.id, moduloDisciplinaId: md.id }, 'Aula 1\nAula 2\nAula 3')).toBe(3)
    const [a1] = (await repos.aula.listarPor('moduloDisciplinaId', md.id)).sort((x, y) => x.ordem - y.ordem)
    await repos.aula.atualizar(a1.id, { status: 'concluida', dataPrevista: '2026-12-01' })

    const b2Id = await duplicarModulo(db, b1.id)
    expect(await repos.modulo.obter(b2Id)).toMatchObject({ nome: 'B1 (cópia)', ordem: 1, cargaHorariaHoras: 40 })
    const mdsB2 = await repos.moduloDisciplina.listarPor('moduloId', b2Id)
    const aulasB2 = await repos.aula.listarPorVarios('moduloDisciplinaId', mdsB2.map((m) => m.id))
    expect(aulasB2).toHaveLength(3)
    expect(aulasB2.every((a) => a.status === 'nao_iniciada')).toBe(true)
    expect(aulasB2.some((a) => a.dataPrevista === '2026-12-01')).toBe(true)
    // original intacto
    expect((await repos.aula.obter(a1.id))?.status).toBe('concluida')

    const cron2 = await duplicarCronograma(db, cron.id)
    expect((await repos.modulo.listarPor('cronogramaId', cron2)).map((m) => m.nome).sort()).toEqual(['B1', 'B1 (cópia)'])
  })
})

describe('caderno de erros', () => {
  it('calcula indicadores, somando a mesma disciplina de editais diferentes', () => {
    const nomes = {
      disciplina: new Map([['d1', 'Português'], ['d2', 'português'], ['d3', 'Matemática']]),
      topico: new Map([['t1', 'Crase'], ['t2', 'Juros']]),
    }
    const ind = indicadoresErros(
      [
        { disciplinaId: 'd1', topicoId: 't1', banca: 'Cesgranrio', motivo: 'desatencao', data: '2026-10-02' },
        { disciplinaId: 'd2', topicoId: 't1', banca: 'cesgranrio', motivo: 'desatencao', data: '2026-11-05' },
        { disciplinaId: 'd3', topicoId: 't2', banca: 'FGV', motivo: 'erro_calculo', data: '2026-11-07' },
        { disciplinaId: null, topicoId: null, motivo: 'interpretacao', data: '2026-11-08' },
      ],
      nomes,
    )
    expect(ind.total).toBe(4)
    expect(ind.porDisciplina[0]).toMatchObject({ rotulo: 'Português', total: 2 })
    expect(ind.porBanca[0]).toMatchObject({ total: 2 })
    expect(ind.porMotivo[0]).toMatchObject({ rotulo: 'Desatenção', total: 2 })
    expect(ind.recorrentes).toEqual([{ chave: 'crase', rotulo: 'Crase', total: 2 }])
    expect(ind.porMes).toEqual([{ mes: '2026-10', erros: 1 }, { mes: '2026-11', erros: 3 }])
  })

  it('cria flashcard a partir do erro uma única vez, no baralho do concurso', async () => {
    const { db, repos, concurso } = await banco()
    const erro = await repos.erro.criar({
      concursoId: concurso.id,
      enunciado: 'Quem preside o CMN?',
      alternativas: ['Presidente do Bacen', 'Ministro da Fazenda'],
      respostaCorreta: 'B',
      explicacao: 'O Ministro da Fazenda preside o CMN.',
      data: '2026-11-28',
      motivo: 'memorizacao_insuficiente',
    })
    const r1 = await criarFlashcardDeErro(db, erro.id)
    const r2 = await criarFlashcardDeErro(db, erro.id)
    expect(r1.jaExistia).toBe(false)
    expect(r2).toEqual({ id: r1.id, jaExistia: true })
    const f = await repos.flashcard.obter(r1.id)
    expect(f?.frente).toBe('Quem preside o CMN?\nA) Presidente do Bacen\nB) Ministro da Fazenda')
    expect(f?.verso).toBe('Resposta: B')
    expect(f?.origemErroId).toBe(erro.id)
    const baralhos = await repos.baralho.listarPor('concursoId', concurso.id)
    expect(baralhos).toHaveLength(1)
    expect(baralhos[0].nome).toBe('BB')
  })
})

describe('questões e desempenho', () => {
  const regs = [
    { data: '2026-11-02', total: 20, acertos: 15, tempoMinutos: 40, disciplinaId: 'd1', topicoId: null, banca: 'FGV' },
    { data: '2026-11-04', total: 10, acertos: 5, disciplinaId: 'd2', topicoId: null, banca: 'Cesgranrio' },
    { data: '2026-11-10', total: 10, acertos: 10, disciplinaId: 'd1', topicoId: null },
  ]

  it('resume totais e taxas', () => {
    expect(resumir(regs)).toEqual({ questoes: 40, acertos: 30, erros: 10, taxaAcerto: 75, taxaErro: 25, minutos: 40 })
    expect(resumir([]).taxaAcerto).toBeNull()
  })

  it('desempenho por disciplina e evolução semanal', () => {
    const nomes = new Map([['d1', 'Português'], ['d2', 'Matemática']])
    const por = desempenhoPor(regs, (r) => (r.disciplinaId ? nomes.get(r.disciplinaId) : undefined))
    expect(por.map((d) => [d.rotulo, d.questoes, d.taxaAcerto])).toEqual([['Português', 30, (25 / 30) * 100], ['Matemática', 10, 50]])
    const sem = evolucaoSemanal(regs)
    expect(sem.map((s) => [s.semana, s.questoes])).toEqual([['2026-11-02', 30], ['2026-11-09', 10]])
    expect(taxaErroMensal(regs)).toEqual([{ mes: '2026-11', taxaErro: 25 }])
  })

  it('filtra por período (datas inclusivas)', () => {
    expect(noPeriodo(regs, '2026-11-04', '2026-11-10')).toHaveLength(2)
    expect(noPeriodo(regs)).toHaveLength(3)
  })
})
