import type { StudyFlowDB } from '@/database/db'
import { criarNaTransacao, extrairDados, tabelaDe } from '@/database/operacoes'
import type { RegistroGenerico } from '@/database/types'
import { interpretarLote } from './lote'

const visiveis = (l: RegistroGenerico[]) => l.filter((r) => !r.deletedAt).sort((a, b) => Number(a.ordem ?? 0) - Number(b.ordem ?? 0))
const proxima = (l: RegistroGenerico[]) => l.reduce((m, r) => Math.max(m, Number(r.ordem ?? 0)), -1) + 1

async function por(db: StudyFlowDB, entidade: 'modulo' | 'moduloDisciplina' | 'aula', campo: string, valor: string) {
  return visiveis(await tabelaDe(db, entidade).where(campo).equals(valor).toArray())
}

async function obter(db: StudyFlowDB, entidade: 'cronograma' | 'modulo', id: string) {
  const r = await tabelaDe(db, entidade).get(id)
  if (!r || r.deletedAt) throw new Error(`Registro não encontrado: ${entidade} ${id}`)
  return r
}

/** Copia o módulo com disciplinas e aulas. As aulas voltam para "Não iniciada"; datas e durações são mantidas. */
async function copiarModulo(db: StudyFlowDB, modulo: RegistroGenerico, alteracoes: Record<string, unknown>) {
  const novo = await criarNaTransacao(db, 'modulo', { ...extrairDados(modulo), ...alteracoes })
  for (const md of await por(db, 'moduloDisciplina', 'moduloId', modulo.id)) {
    const novaMd = await criarNaTransacao(db, 'moduloDisciplina', { ...extrairDados(md), moduloId: novo.id })
    for (const aula of await por(db, 'aula', 'moduloDisciplinaId', md.id)) {
      await criarNaTransacao(db, 'aula', { ...extrairDados(aula), moduloDisciplinaId: novaMd.id, status: 'nao_iniciada' })
    }
  }
  return novo
}

export function duplicarModulo(db: StudyFlowDB, moduloId: string): Promise<string> {
  return db.transaction('rw', db.tables, async () => {
    const modulo = await obter(db, 'modulo', moduloId)
    const irmaos = await por(db, 'modulo', 'cronogramaId', String(modulo.cronogramaId))
    const novo = await copiarModulo(db, modulo, { nome: `${modulo.nome} (cópia)`, ordem: proxima(irmaos) })
    return novo.id
  })
}

export function duplicarCronograma(db: StudyFlowDB, cronogramaId: string): Promise<string> {
  return db.transaction('rw', db.tables, async () => {
    const cron = await obter(db, 'cronograma', cronogramaId)
    const novo = await criarNaTransacao(db, 'cronograma', { ...extrairDados(cron), nome: `${cron.nome} (cópia)` })
    for (const modulo of await por(db, 'modulo', 'cronogramaId', cronogramaId)) {
      await copiarModulo(db, modulo, { cronogramaId: novo.id })
    }
    return novo.id
  })
}

/** Cria aulas no fim da disciplina do módulo, uma por linha (só o título; o resto se edita depois). */
export function criarAulasEmLote(
  db: StudyFlowDB,
  destino: { concursoId: string; moduloDisciplinaId: string },
  texto: string,
): Promise<number> {
  const titulos = interpretarLote(texto, true).map((i) => i.nome)
  return db.transaction('rw', db.tables, async () => {
    let ordem = proxima(await por(db, 'aula', 'moduloDisciplinaId', destino.moduloDisciplinaId))
    for (const titulo of titulos) await criarNaTransacao(db, 'aula', { ...destino, titulo, ordem: ordem++ })
    return titulos.length
  })
}
