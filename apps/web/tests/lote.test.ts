import { StudyFlowDB } from '@/database/db'
import { criarRepositorios } from '@/repositories'
import { criarDisciplinasEmLote, criarTopicosEmLote, interpretarLote } from '@/services/lote'
import { novoUuid } from '@/utils/uuid'

describe('interpretação do texto colado', () => {
  it('separa assuntos e subassuntos e remove numeração', () => {
    const texto = `1. Sistema Financeiro Nacional
  - Conselho Monetário Nacional
  - Banco Central do Brasil;
2 Mercado de câmbio

• Operações de câmbio
I - Produtos bancários`
    expect(interpretarLote(texto)).toEqual([
      { nome: 'Sistema Financeiro Nacional', subs: ['Conselho Monetário Nacional', 'Banco Central do Brasil'] },
      { nome: 'Mercado de câmbio', subs: ['Operações de câmbio'] },
      { nome: 'Produtos bancários', subs: [] },
    ])
  })

  it('subassunto sem assunto anterior vira assunto', () => {
    expect(interpretarLote('- Crase')).toEqual([{ nome: 'Crase', subs: [] }])
  })

  it('sem níveis: todas as linhas no mesmo nível', () => {
    expect(interpretarLote('Português\n  - Matemática', true).map((i) => i.nome)).toEqual(['Português', 'Matemática'])
  })

  it('mantém números que fazem parte do nome', () => {
    expect(interpretarLote('Lei 8.112/90')[0].nome).toBe('Lei 8.112/90')
    expect(interpretarLote('LC 101/2000')[0].nome).toBe('LC 101/2000')
    expect(interpretarLote('IV. Direito Civil')[0].nome).toBe('Direito Civil')
  })
})

describe('criação em lote', () => {
  const bancos: StudyFlowDB[] = []
  afterEach(async () => {
    for (const db of bancos.splice(0)) {
      db.close()
      await db.delete()
    }
  })

  it('cria disciplinas, assuntos e subassuntos no fim da lista', async () => {
    const db = new StudyFlowDB(`teste-${novoUuid()}`)
    bancos.push(db)
    const repos = criarRepositorios(db)
    const c = await repos.concurso.criar({ nome: 'BB', instituicao: 'Banco do Brasil' })
    const e = await repos.edital.criar({ concursoId: c.id, nome: 'Edital', ordem: 0 })
    const base = { concursoId: c.id, editalId: e.id }

    expect(await criarDisciplinasEmLote(db, base, 'Português\nMatemática\n\n')).toBe(2)
    const [port] = (await repos.disciplina.listarPor('editalId', e.id)).sort((a, b) => a.ordem - b.ordem)
    expect(port.nome).toBe('Português')

    const destino = { ...base, disciplinaId: port.id, parentId: null }
    expect(await criarTopicosEmLote(db, destino, 'Crase\n- Casos obrigatórios\nConcordância')).toBe(3)
    expect(await criarTopicosEmLote(db, destino, 'Regência')).toBe(1)

    const topicos = await repos.topico.listarPor('disciplinaId', port.id)
    const assuntos = topicos.filter((t) => !t.parentId).sort((a, b) => a.ordem - b.ordem)
    expect(assuntos.map((t) => [t.nome, t.ordem])).toEqual([['Crase', 0], ['Concordância', 1], ['Regência', 2]])
    expect(topicos.find((t) => t.nome === 'Casos obrigatórios')?.parentId).toBe(assuntos[0].id)
  })
})
