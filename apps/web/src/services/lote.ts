/**
 * Cadastro em lote a partir de texto colado (ex.: o conteúdo programático do edital).
 * Uma linha por item. Linhas que começam com recuo, "-", "–", "•", "*" ou "a)" viram subassuntos
 * do assunto anterior. Numeração no início ("1.", "1.2", "I -") é removida.
 */
import type { StudyFlowDB } from '@/database/db'
import { criarNaTransacao, tabelaDe } from '@/database/operacoes'

export interface ItemLote {
  nome: string
  subs: string[]
}

const RECUO = /^(\s{2,}|\t)/
const MARCADOR = /^([-–—•*]|[a-z]\))\s*/i
// Números ("1.", "1.2", "3 ") ou romanos seguidos de pontuação ("I -", "IV."), para não cortar siglas como "LC 101".
const NUMERACAO = /^(\d+(\.\d+)*\s*[.)\-–—:]?|[IVXLC]+\s*[.)\-–—:])\s+/i

function ehLinhaDeSub(linha: string): boolean {
  return RECUO.test(linha) || MARCADOR.test(linha.trim())
}

function limpar(linha: string): string {
  return linha.trim().replace(MARCADOR, '').replace(NUMERACAO, '').replace(/[;.]\s*$/, '').trim()
}

/** Interpreta o texto. Com `semNiveis`, todas as linhas viram itens do mesmo nível. */
export function interpretarLote(texto: string, semNiveis = false): ItemLote[] {
  const itens: ItemLote[] = []
  for (const bruta of texto.split(/\r?\n/)) {
    if (!bruta.trim()) continue
    const nome = limpar(bruta)
    if (!nome) continue
    const ehSub = !semNiveis && ehLinhaDeSub(bruta) && itens.length > 0
    if (ehSub) itens[itens.length - 1].subs.push(nome)
    else itens.push({ nome, subs: [] })
  }
  return itens
}

async function proximaOrdemTopico(db: StudyFlowDB, disciplinaId: string, parentId: string | null) {
  const irmaos = (await tabelaDe(db, 'topico').where('disciplinaId').equals(disciplinaId).toArray()).filter(
    (t) => !t.deletedAt && ((t.parentId as string | null) ?? null) === parentId,
  )
  return irmaos.reduce((m, t) => Math.max(m, Number(t.ordem)), -1) + 1
}

/** Cria assuntos (e subassuntos) no fim da lista. Com `parentId`, todas as linhas viram subassuntos dele. */
export function criarTopicosEmLote(
  db: StudyFlowDB,
  destino: { concursoId: string; editalId: string; disciplinaId: string; parentId: string | null },
  texto: string,
): Promise<number> {
  const itens = interpretarLote(texto, destino.parentId !== null)
  return db.transaction('rw', db.tables, async () => {
    let ordem = await proximaOrdemTopico(db, destino.disciplinaId, destino.parentId)
    let criados = 0
    for (const item of itens) {
      const assunto = await criarNaTransacao(db, 'topico', { ...destino, nome: item.nome, ordem: ordem++ })
      criados++
      for (const [i, sub] of item.subs.entries()) {
        await criarNaTransacao(db, 'topico', { ...destino, parentId: assunto.id, nome: sub, ordem: i })
        criados++
      }
    }
    return criados
  })
}

export function criarDisciplinasEmLote(
  db: StudyFlowDB,
  destino: { concursoId: string; editalId: string },
  texto: string,
): Promise<number> {
  const nomes = interpretarLote(texto, true).map((i) => i.nome)
  return db.transaction('rw', db.tables, async () => {
    const irmas = (await tabelaDe(db, 'disciplina').where('editalId').equals(destino.editalId).toArray()).filter(
      (d) => !d.deletedAt,
    )
    let ordem = irmas.reduce((m, d) => Math.max(m, Number(d.ordem)), -1) + 1
    for (const nome of nomes) await criarNaTransacao(db, 'disciplina', { ...destino, nome, ordem: ordem++ })
    return nomes.length
  })
}
