import { ID_CONFIGURACAO } from '@studyflow/shared'
import { StudyFlowDB } from '@/database/db'
import { tabelaDe } from '@/database/operacoes'
import { criarRepositorios, removerComFilhos } from '@/repositories'
import { obterConfiguracao } from '@/services/configuracao'
import { novoUuid } from '@/utils/uuid'

const bancos: StudyFlowDB[] = []

function novoBanco() {
  const db = new StudyFlowDB(`teste-${novoUuid()}`)
  bancos.push(db)
  return { db, repos: criarRepositorios(db) }
}

afterEach(async () => {
  for (const db of bancos.splice(0)) {
    db.close()
    await db.delete()
  }
})

/** Simula o que a sincronização fará: o servidor aceitou o registro numa certa versão. */
async function marcarSincronizado(db: StudyFlowDB, entidade: Parameters<typeof tabelaDe>[1], id: string, versao = 1) {
  const tabela = tabelaDe(db, entidade)
  await tabela.update(id, { version: versao, syncState: 'synced' })
  const pendente = await db.outbox.where('[entity+recordId]').equals([entidade, id]).first()
  if (pendente) await db.outbox.delete(pendente.opId)
}

const concursoBase = { nome: 'Banestes', instituicao: 'Banestes' }

describe('cadastro e edição de concursos', () => {
  it('cria com UUID, datas, versão 0, estado pendente e padrões aplicados', async () => {
    const { repos } = novoBanco()
    const c = await repos.concurso.criar({ ...concursoBase, banca: 'Fundatec' })
    expect(c.id).toMatch(/^[0-9a-f-]{36}$/)
    expect(c.version).toBe(0)
    expect(c.deletedAt).toBeNull()
    expect(c.syncState).toBe('pending')
    expect(c.situacao).toBe('planejado')
    expect(c.arquivado).toBe(false)
    expect(c.createdAt).toBe(c.updatedAt)
  })

  it('registra a alteração na fila de sincronização na mesma operação', async () => {
    const { db, repos } = novoBanco()
    const c = await repos.concurso.criar(concursoBase)
    const fila = await db.outbox.toArray()
    expect(fila).toHaveLength(1)
    expect(fila[0]).toMatchObject({ entity: 'concurso', recordId: c.id, op: 'upsert', baseVersion: 0, attempts: 0 })
  })

  it('recusa dados inválidos sem gravar nada', async () => {
    const { db, repos } = novoBanco()
    await expect(repos.concurso.criar({ nome: '', instituicao: 'X' })).rejects.toThrow()
    expect(await repos.concurso.contar()).toBe(0)
    expect(await db.outbox.count()).toBe(0)
  })

  it('edita e duplica o nome sem criar registro novo', async () => {
    const { repos } = novoBanco()
    const c = await repos.concurso.criar(concursoBase)
    const editado = await repos.concurso.atualizar(c.id, { cargo: 'Analista', arquivado: true })
    expect(editado).toMatchObject({ id: c.id, cargo: 'Analista', arquivado: true, nome: 'Banestes' })
    expect(await repos.concurso.contar()).toBe(1)
  })

  it('edição inválida não altera o registro', async () => {
    const { repos } = novoBanco()
    const c = await repos.concurso.criar(concursoBase)
    await expect(repos.concurso.atualizar(c.id, { nome: '' })).rejects.toThrow()
    expect((await repos.concurso.obter(c.id))?.nome).toBe('Banestes')
  })

  it('não edita registro inexistente', async () => {
    const { repos } = novoBanco()
    await expect(repos.concurso.atualizar(novoUuid(), { cargo: 'X' })).rejects.toThrow('não encontrado')
  })
})

describe('fila de sincronização (outbox)', () => {
  it('várias edições do mesmo registro viram uma entrada só, com a versão original', async () => {
    const { db, repos } = novoBanco()
    const c = await repos.concurso.criar(concursoBase)
    await marcarSincronizado(db, 'concurso', c.id, 3)

    await repos.concurso.atualizar(c.id, { cargo: 'A' })
    const primeira = (await db.outbox.toArray())[0]
    await repos.concurso.atualizar(c.id, { cargo: 'B' })
    await repos.concurso.atualizar(c.id, { cargo: 'C' })

    const fila = await db.outbox.toArray()
    expect(fila).toHaveLength(1)
    expect(fila[0].baseVersion).toBe(3)
    expect(fila[0].payload.cargo).toBe('C')
    expect(fila[0].opId).not.toBe(primeira.opId)
    expect(fila[0].createdAt).toBe(primeira.createdAt)
  })

  it('usa sempre o mesmo identificador de aparelho', async () => {
    const { repos } = novoBanco()
    const a = await repos.concurso.criar(concursoBase)
    const b = await repos.concurso.criar({ nome: 'BB', instituicao: 'Banco do Brasil' })
    expect(a.deviceId).toBe(b.deviceId)
  })
})

describe('exclusão', () => {
  it('apaga de verdade o que nunca foi sincronizado e limpa a fila', async () => {
    const { db, repos } = novoBanco()
    const c = await repos.concurso.criar(concursoBase)
    await repos.concurso.remover(c.id)
    expect(await tabelaDe(db, 'concurso').count()).toBe(0)
    expect(await db.outbox.count()).toBe(0)
  })

  it('usa tombstone no que já foi sincronizado, para não reaparecer em outro aparelho', async () => {
    const { db, repos } = novoBanco()
    const c = await repos.concurso.criar(concursoBase)
    await marcarSincronizado(db, 'concurso', c.id, 2)

    await repos.concurso.remover(c.id)

    expect(await repos.concurso.obter(c.id)).toBeUndefined()
    expect(await repos.concurso.listar()).toHaveLength(0)
    expect(await repos.concurso.contar()).toBe(0)
    const guardado = await tabelaDe(db, 'concurso').get(c.id)
    expect(guardado?.deletedAt).toBeTruthy()
    expect(guardado?.syncState).toBe('pending')
    const fila = await db.outbox.toArray()
    expect(fila).toHaveLength(1)
    expect(fila[0]).toMatchObject({ op: 'delete', baseVersion: 2 })
  })

  it('não permite editar registro excluído', async () => {
    const { db, repos } = novoBanco()
    const c = await repos.concurso.criar(concursoBase)
    await marcarSincronizado(db, 'concurso', c.id)
    await repos.concurso.remover(c.id)
    await expect(repos.concurso.atualizar(c.id, { cargo: 'X' })).rejects.toThrow()
  })
})

async function montarEdital(repos: ReturnType<typeof criarRepositorios>, concursoId: string, nome: string) {
  const edital = await repos.edital.criar({ concursoId, nome, ordem: 0 })
  const disciplina = await repos.disciplina.criar({ concursoId, editalId: edital.id, nome: 'Português', ordem: 0 })
  const assunto = await repos.topico.criar({
    concursoId, editalId: edital.id, disciplinaId: disciplina.id, nome: 'Interpretação de texto', ordem: 0,
  })
  const sub = await repos.topico.criar({
    concursoId, editalId: edital.id, disciplinaId: disciplina.id, parentId: assunto.id, nome: 'Tipos de texto', ordem: 0,
  })
  return { edital, disciplina, assunto, sub }
}

describe('múltiplos editais independentes', () => {
  it('Português concluído no edital 1 não altera o edital 2', async () => {
    const { repos } = novoBanco()
    const c = await repos.concurso.criar(concursoBase)
    const e1 = await montarEdital(repos, c.id, 'Edital 1')
    const e2 = await montarEdital(repos, c.id, 'Edital 2')

    await repos.topico.atualizar(e1.assunto.id, { status: 'concluido' })

    expect(e1.disciplina.id).not.toBe(e2.disciplina.id)
    expect((await repos.topico.obter(e1.assunto.id))?.status).toBe('concluido')
    expect((await repos.topico.obter(e2.assunto.id))?.status).toBe('nao_iniciado')
    const doEdital2 = await repos.topico.listarPor('editalId', e2.edital.id)
    expect(doEdital2.every((t) => t.status === 'nao_iniciado')).toBe(true)
  })

  it('lista só os registros do concurso pedido', async () => {
    const { repos } = novoBanco()
    const a = await repos.concurso.criar(concursoBase)
    const b = await repos.concurso.criar({ nome: 'BB', instituicao: 'Banco do Brasil' })
    await repos.edital.criar({ concursoId: a.id, nome: 'A1', ordem: 0 })
    await repos.edital.criar({ concursoId: b.id, nome: 'B1', ordem: 0 })
    const deA = await repos.edital.listarPor('concursoId', a.id)
    expect(deA.map((e) => e.nome)).toEqual(['A1'])
  })
})

describe('exclusão em cascata', () => {
  it('exclui o edital com disciplinas e tópicos e preserva os outros', async () => {
    const { db, repos } = novoBanco()
    const c = await repos.concurso.criar(concursoBase)
    const e1 = await montarEdital(repos, c.id, 'Edital 1')
    const e2 = await montarEdital(repos, c.id, 'Edital 2')

    const total = await removerComFilhos(db, 'edital', e1.edital.id)

    expect(total).toBe(4) // edital + disciplina + assunto + subassunto
    expect(await repos.edital.obter(e1.edital.id)).toBeUndefined()
    expect(await repos.topico.listarPor('editalId', e1.edital.id)).toHaveLength(0)
    expect(await repos.edital.obter(e2.edital.id)).toBeDefined()
    expect(await repos.topico.listarPor('editalId', e2.edital.id)).toHaveLength(2)
    expect(await repos.concurso.obter(c.id)).toBeDefined()
  })

  it('gera tombstones para tudo o que já estava sincronizado', async () => {
    const { db, repos } = novoBanco()
    const c = await repos.concurso.criar(concursoBase)
    const e1 = await montarEdital(repos, c.id, 'Edital 1')
    for (const [nome, id] of [
      ['edital', e1.edital.id], ['disciplina', e1.disciplina.id], ['topico', e1.assunto.id], ['topico', e1.sub.id],
    ] as const) await marcarSincronizado(db, nome, id)

    await removerComFilhos(db, 'edital', e1.edital.id)

    const fila = await db.outbox.toArray()
    expect(fila.filter((f) => f.op === 'delete')).toHaveLength(4)
    expect((await tabelaDe(db, 'topico').get(e1.sub.id))?.deletedAt).toBeTruthy()
  })
})

describe('busca e filtros offline', () => {
  it('ignora acentos e maiúsculas', async () => {
    const { repos } = novoBanco()
    await repos.concurso.criar({ nome: 'Conhecimentos Bancários', instituicao: 'BB' })
    await repos.concurso.criar({ nome: 'TJDFT', instituicao: 'Tribunal' })
    const achou = await repos.concurso.buscar('BANCARIOS', ['nome'])
    expect(achou.map((c) => c.nome)).toEqual(['Conhecimentos Bancários'])
    expect(await repos.concurso.buscar('', ['nome'])).toHaveLength(2)
  })

  it('filtra por função', async () => {
    const { repos } = novoBanco()
    await repos.concurso.criar({ ...concursoBase, arquivado: true })
    await repos.concurso.criar({ nome: 'BB', instituicao: 'BB' })
    const ativos = await repos.concurso.listar((c) => !c.arquivado)
    expect(ativos).toHaveLength(1)
  })
})

describe('questões e flashcards', () => {
  it('recusa acertos maiores que o total de questões', async () => {
    const { repos } = novoBanco()
    const c = await repos.concurso.criar(concursoBase)
    await expect(
      repos.registroQuestoes.criar({ concursoId: c.id, data: '2026-11-28', total: 10, acertos: 11 }),
    ).rejects.toThrow()
    const ok = await repos.registroQuestoes.criar({ concursoId: c.id, data: '2026-11-28', total: 10, acertos: 7 })
    expect(ok.acertos).toBe(7)
  })

  it('cria flashcard com o estado inicial do SM-2', async () => {
    const { repos } = novoBanco()
    const baralho = await repos.baralho.criar({ nome: 'Banestes' })
    const f = await repos.flashcard.criar({ baralhoId: baralho.id, frente: 'CMN', verso: 'Conselho Monetário Nacional' })
    expect(f).toMatchObject({ facilidade: 2.5, intervaloDias: 0, repeticoes: 0, proximaRevisao: null, favorito: false })
  })
})

describe('configuração única', () => {
  it('cria uma só vez, mesmo com chamadas simultâneas', async () => {
    const { repos } = novoBanco()
    const [a, b] = await Promise.all([obterConfiguracao(repos.configuracao), obterConfiguracao(repos.configuracao)])
    expect(a.id).toBe(ID_CONFIGURACAO)
    expect(b.id).toBe(ID_CONFIGURACAO)
    expect(await repos.configuracao.contar()).toBe(1)
    expect(a.pomodoro).toEqual({ focoMinutos: 25, pausaMinutos: 5, pausaLongaMinutos: 15, ciclosAtePausaLonga: 4 })
  })
})

describe('funcionamento offline', () => {
  it('os dados continuam disponíveis depois de fechar e reabrir o banco, sem rede', async () => {
    const nome = `teste-${novoUuid()}`
    const db1 = new StudyFlowDB(nome)
    bancos.push(db1)
    const c = await criarRepositorios(db1).concurso.criar(concursoBase)
    db1.close()

    const db2 = new StudyFlowDB(nome)
    bancos.push(db2)
    const lido = await criarRepositorios(db2).concurso.obter(c.id)
    expect(lido?.nome).toBe('Banestes')
    expect(await db2.outbox.count()).toBe(1) // a alteração pendente também sobrevive
  })
})
