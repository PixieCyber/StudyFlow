import { StudyFlowDB } from '@/database/db'
import { criarRepositorios } from '@/repositories'
import {
  definirStatusTopico,
  duplicarConcurso,
  duplicarDisciplina,
  duplicarEdital,
  duplicarTopico,
  moverNaLista,
  reordenar,
} from '@/services/estrutura'
import { novoUuid } from '@/utils/uuid'

const bancos: StudyFlowDB[] = []
afterEach(async () => {
  for (const db of bancos.splice(0)) {
    db.close()
    await db.delete()
  }
})

async function cenario() {
  const db = new StudyFlowDB(`teste-${novoUuid()}`)
  bancos.push(db)
  const repos = criarRepositorios(db)
  const concurso = await repos.concurso.criar({ nome: 'Banestes', instituicao: 'Banestes' })
  const edital = await repos.edital.criar({ concursoId: concurso.id, nome: 'Edital 1', ordem: 0 })
  const base = { concursoId: concurso.id, editalId: edital.id }
  const disciplina = await repos.disciplina.criar({ ...base, nome: 'Conhecimentos Bancários', ordem: 0 })
  const assunto = await repos.topico.criar({ ...base, disciplinaId: disciplina.id, nome: 'SFN', ordem: 0 })
  const sub1 = await repos.topico.criar({ ...base, disciplinaId: disciplina.id, parentId: assunto.id, nome: 'CMN', ordem: 0 })
  const sub2 = await repos.topico.criar({ ...base, disciplinaId: disciplina.id, parentId: assunto.id, nome: 'Bacen', ordem: 1 })
  return { db, repos, concurso, edital, disciplina, assunto, sub1, sub2 }
}

describe('status em cascata', () => {
  it('marcar o assunto marca todos os subassuntos', async () => {
    const { db, repos, assunto, sub1, sub2 } = await cenario()
    await definirStatusTopico(db, assunto.id, 'concluido')
    expect((await repos.topico.obter(sub1.id))?.status).toBe('concluido')
    expect((await repos.topico.obter(sub2.id))?.status).toBe('concluido')
    await definirStatusTopico(db, assunto.id, 'nao_iniciado')
    expect((await repos.topico.obter(sub1.id))?.status).toBe('nao_iniciado')
  })

  it('marcar um subassunto não altera os irmãos', async () => {
    const { db, repos, sub1, sub2 } = await cenario()
    await definirStatusTopico(db, sub1.id, 'revisar')
    expect((await repos.topico.obter(sub1.id))?.status).toBe('revisar')
    expect((await repos.topico.obter(sub2.id))?.status).toBe('nao_iniciado')
  })
})

describe('duplicação', () => {
  it('duplica o edital com nova estrutura, progresso zerado e independente do original', async () => {
    const { db, repos, concurso, edital, sub1 } = await cenario()
    await definirStatusTopico(db, sub1.id, 'concluido')

    const novoId = await duplicarEdital(db, edital.id)

    const novo = await repos.edital.obter(novoId)
    expect(novo).toMatchObject({ nome: 'Edital 1 (cópia)', ordem: 1, concursoId: concurso.id })
    const topicosNovos = await repos.topico.listarPor('editalId', novoId)
    expect(topicosNovos).toHaveLength(3)
    expect(topicosNovos.every((t) => t.status === 'nao_iniciado')).toBe(true)
    const subsNovos = topicosNovos.filter((t) => t.parentId)
    const assuntoNovo = topicosNovos.find((t) => !t.parentId)
    expect(subsNovos.every((t) => t.parentId === assuntoNovo?.id)).toBe(true)

    // Concluir na cópia não altera o original
    await definirStatusTopico(db, assuntoNovo!.id, 'concluido')
    const original = await repos.topico.listarPor('editalId', edital.id)
    expect(original.find((t) => t.nome === 'Bacen')?.status).toBe('nao_iniciado')
  })

  it('duplica disciplina e assunto no mesmo lugar, no fim da lista', async () => {
    const { db, repos, edital, disciplina, assunto } = await cenario()
    const discId = await duplicarDisciplina(db, disciplina.id)
    expect(await repos.disciplina.obter(discId)).toMatchObject({ editalId: edital.id, ordem: 1 })
    expect(await repos.topico.listarPor('disciplinaId', discId)).toHaveLength(3)

    const assuntoId = await duplicarTopico(db, assunto.id)
    expect(await repos.topico.obter(assuntoId)).toMatchObject({ nome: 'SFN (cópia)', ordem: 1, parentId: null })
    expect(await repos.topico.listarPor('parentId', assuntoId)).toHaveLength(2)
  })

  it('duplica o concurso com todos os editais', async () => {
    const { db, repos, concurso } = await cenario()
    await repos.edital.criar({ concursoId: concurso.id, nome: 'Edital 2', ordem: 1 })
    const novoId = await duplicarConcurso(db, concurso.id)
    expect((await repos.concurso.obter(novoId))?.nome).toBe('Banestes (cópia)')
    const editais = await repos.edital.listarPor('concursoId', novoId)
    expect(editais.map((e) => e.nome).sort()).toEqual(['Edital 1', 'Edital 2'])
    expect(await repos.topico.listarPor('concursoId', novoId)).toHaveLength(3)
  })
})

describe('reordenação', () => {
  it('troca de posição e só regrava o que mudou', async () => {
    const { db, repos, sub1, sub2 } = await cenario()
    const nova = moverNaLista([sub1.id, sub2.id], sub2.id, -1)
    expect(nova).toEqual([sub2.id, sub1.id])
    await reordenar(db, 'topico', nova!)
    expect((await repos.topico.obter(sub2.id))?.ordem).toBe(0)
    expect((await repos.topico.obter(sub1.id))?.ordem).toBe(1)
  })

  it('não move além das pontas', () => {
    expect(moverNaLista(['a', 'b'], 'a', -1)).toBeNull()
    expect(moverNaLista(['a', 'b'], 'b', 1)).toBeNull()
  })
})
