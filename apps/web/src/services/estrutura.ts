/**
 * Operações que envolvem vários registros de uma vez (sempre em uma única transação):
 * status em cascata, reordenação e duplicação de concursos, editais, disciplinas e assuntos.
 */
import type { NomeEntidade } from '@studyflow/shared'
import type { StudyFlowDB } from '@/database/db'
import { atualizarNaTransacao, criarNaTransacao, extrairDados, tabelaDe } from '@/database/operacoes'
import type { RegistroGenerico } from '@/database/types'
import type { StatusTopico } from './progresso'

const ordemDe = (r: RegistroGenerico) => (typeof r.ordem === 'number' ? r.ordem : 0)
const porOrdem = (a: RegistroGenerico, b: RegistroGenerico) => ordemDe(a) - ordemDe(b)

async function visiveisPor(db: StudyFlowDB, entidade: NomeEntidade, campo: string, valor: string) {
  const lista = await tabelaDe(db, entidade).where(campo).equals(valor).toArray()
  return lista.filter((r) => !r.deletedAt).sort(porOrdem)
}

async function obterVisivel(db: StudyFlowDB, entidade: NomeEntidade, id: string) {
  const r = await tabelaDe(db, entidade).get(id)
  if (!r || r.deletedAt) throw new Error(`Registro não encontrado: ${entidade} ${id}`)
  return r
}

const proximaOrdem = (irmaos: RegistroGenerico[]) => irmaos.reduce((m, r) => Math.max(m, ordemDe(r)), -1) + 1
const nomeCopia = (nome: unknown) => `${String(nome)} (cópia)`

/** Define o status de um tópico. Num assunto com subassuntos, aplica o mesmo status a todos eles. */
export function definirStatusTopico(db: StudyFlowDB, id: string, status: StatusTopico): Promise<void> {
  return db.transaction('rw', db.tables, async () => {
    const topico = await obterVisivel(db, 'topico', id)
    if (topico.status !== status) await atualizarNaTransacao(db, 'topico', id, { status })
    for (const sub of await visiveisPor(db, 'topico', 'parentId', id)) {
      if (sub.status !== status) await atualizarNaTransacao(db, 'topico', sub.id, { status })
    }
  })
}

/** Grava `ordem` = posição na lista. Só altera (e sincroniza) o que mudou de lugar. */
export function reordenar(db: StudyFlowDB, entidade: NomeEntidade, idsEmOrdem: string[]): Promise<void> {
  return db.transaction('rw', db.tables, async () => {
    for (const [posicao, id] of idsEmOrdem.entries()) {
      const r = await tabelaDe(db, entidade).get(id)
      if (r && !r.deletedAt && r.ordem !== posicao) {
        await atualizarNaTransacao(db, entidade, id, { ordem: posicao })
      }
    }
  })
}

/** Nova ordem dos ids com `id` trocado de lugar com o vizinho; `null` se não há para onde mover. */
export function moverNaLista(ids: string[], id: string, direcao: -1 | 1): string[] | null {
  const i = ids.indexOf(id)
  const j = i + direcao
  if (i < 0 || j < 0 || j >= ids.length) return null
  const nova = [...ids]
  ;[nova[i], nova[j]] = [nova[j], nova[i]]
  return nova
}

function copiaDe(registro: RegistroGenerico, alteracoes: Record<string, unknown>) {
  return { ...extrairDados(registro), ...alteracoes }
}

/** Copia um assunto (e seus subassuntos), sempre com status "Não iniciado". */
async function copiarTopico(
  db: StudyFlowDB,
  topico: RegistroGenerico,
  destino: { concursoId: string; editalId: string; disciplinaId: string; parentId: string | null },
  alteracoes: Record<string, unknown> = {},
): Promise<RegistroGenerico> {
  const novo = await criarNaTransacao(
    db,
    'topico',
    copiaDe(topico, { ...destino, status: 'nao_iniciado', ...alteracoes }),
  )
  for (const sub of await visiveisPor(db, 'topico', 'parentId', topico.id)) {
    await copiarTopico(db, sub, { ...destino, parentId: novo.id })
  }
  return novo
}

async function copiarDisciplina(
  db: StudyFlowDB,
  disciplina: RegistroGenerico,
  destino: { concursoId: string; editalId: string },
  alteracoes: Record<string, unknown> = {},
): Promise<RegistroGenerico> {
  const nova = await criarNaTransacao(db, 'disciplina', copiaDe(disciplina, { ...destino, ...alteracoes }))
  const assuntos = (await visiveisPor(db, 'topico', 'disciplinaId', disciplina.id)).filter((t) => !t.parentId)
  for (const assunto of assuntos) {
    await copiarTopico(db, assunto, { ...destino, disciplinaId: nova.id, parentId: null })
  }
  return nova
}

async function copiarEdital(
  db: StudyFlowDB,
  edital: RegistroGenerico,
  concursoId: string,
  alteracoes: Record<string, unknown> = {},
): Promise<RegistroGenerico> {
  const novo = await criarNaTransacao(db, 'edital', copiaDe(edital, { concursoId, ...alteracoes }))
  for (const disciplina of await visiveisPor(db, 'disciplina', 'editalId', edital.id)) {
    await copiarDisciplina(db, disciplina, { concursoId, editalId: novo.id })
  }
  return novo
}

/** Duplica o edital no mesmo concurso, com progresso zerado. Devolve o id do novo edital. */
export function duplicarEdital(db: StudyFlowDB, editalId: string): Promise<string> {
  return db.transaction('rw', db.tables, async () => {
    const edital = await obterVisivel(db, 'edital', editalId)
    const concursoId = String(edital.concursoId)
    const irmaos = await visiveisPor(db, 'edital', 'concursoId', concursoId)
    const novo = await copiarEdital(db, edital, concursoId, {
      nome: nomeCopia(edital.nome),
      ordem: proximaOrdem(irmaos),
    })
    return novo.id
  })
}

export function duplicarDisciplina(db: StudyFlowDB, disciplinaId: string): Promise<string> {
  return db.transaction('rw', db.tables, async () => {
    const disciplina = await obterVisivel(db, 'disciplina', disciplinaId)
    const editalId = String(disciplina.editalId)
    const irmas = await visiveisPor(db, 'disciplina', 'editalId', editalId)
    const nova = await copiarDisciplina(
      db,
      disciplina,
      { concursoId: String(disciplina.concursoId), editalId },
      { nome: nomeCopia(disciplina.nome), ordem: proximaOrdem(irmas) },
    )
    return nova.id
  })
}

export function duplicarTopico(db: StudyFlowDB, topicoId: string): Promise<string> {
  return db.transaction('rw', db.tables, async () => {
    const topico = await obterVisivel(db, 'topico', topicoId)
    const parentId = (topico.parentId as string | null) ?? null
    const irmaos = (await visiveisPor(db, 'topico', 'disciplinaId', String(topico.disciplinaId))).filter(
      (t) => ((t.parentId as string | null) ?? null) === parentId,
    )
    const novo = await copiarTopico(
      db,
      topico,
      {
        concursoId: String(topico.concursoId),
        editalId: String(topico.editalId),
        disciplinaId: String(topico.disciplinaId),
        parentId,
      },
      { nome: nomeCopia(topico.nome), ordem: proximaOrdem(irmaos) },
    )
    return novo.id
  })
}

/**
 * Duplica o concurso com todos os editais (estrutura e ordem), com progresso zerado.
 * Erros, questões e flashcards NÃO são copiados: são histórico de estudo do concurso original.
 */
export function duplicarConcurso(db: StudyFlowDB, concursoId: string): Promise<string> {
  return db.transaction('rw', db.tables, async () => {
    const concurso = await obterVisivel(db, 'concurso', concursoId)
    const novo = await criarNaTransacao(
      db,
      'concurso',
      copiaDe(concurso, { nome: nomeCopia(concurso.nome), arquivado: false }),
    )
    for (const edital of await visiveisPor(db, 'edital', 'concursoId', concursoId)) {
      await copiarEdital(db, edital, novo.id)
    }
    return novo.id
  })
}
