import Dexie from 'dexie'
import { StudyFlowDB, storesV1 } from '@/database/db'
import { criarRepositorios } from '@/repositories'
import { analisarBackup, aplicarBackup, BackupInvalido, csvDaEntidade, exportarBackup, nomeArquivo } from '@/services/backup'
import { lerConfiguracao, salvarConfiguracao } from '@/services/configuracao'
import {
  aplicarConfig, CONFIG_PADRAO, decorrido, encerrarFase, estadoInicial, fimPrevisto, formatarRelogio, iniciar, lerEstado,
  pausar, restante, retomar, terminou, VINCULO_VAZIO,
} from '@/services/pomodoro'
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

const T0 = Date.UTC(2026, 10, 28, 15, 0, 0)
const MIN = 60_000

describe('Pomodoro: máquina de estados', () => {
  it('conta o tempo por carimbos, sem depender de ticks', () => {
    const e = iniciar(estadoInicial(), T0)
    expect(restante(e, T0)).toBe(25 * MIN)
    expect(restante(e, T0 + 10 * MIN)).toBe(15 * MIN)
    expect(terminou(e, T0 + 24 * MIN)).toBe(false)
    expect(terminou(e, T0 + 25 * MIN)).toBe(true)
    expect(terminou(e, T0 + 5 * 3600_000)).toBe(true) // aba parada por horas
    expect(restante(e, T0 + 5 * 3600_000)).toBe(0)
  })

  it('pausa congela o relógio e retomar continua de onde parou', () => {
    let e = iniciar(estadoInicial(), T0)
    e = pausar(e, T0 + 10 * MIN)
    expect(decorrido(e, T0 + 99 * MIN)).toBe(10 * MIN)
    expect(terminou(e, T0 + 99 * MIN)).toBe(false)
    e = retomar(e, T0 + 20 * MIN)
    expect(restante(e, T0 + 25 * MIN)).toBe(10 * MIN)
    expect(fimPrevisto(e)).toBe(T0 + 35 * MIN)
    expect(e.pausas).toEqual([{ inicio: T0 + 10 * MIN, fim: T0 + 20 * MIN }])
  })

  it('ações fora de ordem não fazem nada', () => {
    const pronto = estadoInicial()
    expect(pausar(pronto, T0)).toBe(pronto)
    expect(retomar(pronto, T0)).toBe(pronto)
    const rodando = iniciar(pronto, T0)
    expect(iniciar(rodando, T0 + MIN)).toBe(rodando)
  })

  it('foco completo gera sessão (sem contar a pausa) e entra na pausa curta', () => {
    let e = iniciar(estadoInicial(CONFIG_PADRAO, { ...VINCULO_VAZIO, categoria: 'concurso', concursoId: 'c1' }), T0)
    e = pausar(e, T0 + 10 * MIN)
    e = retomar(e, T0 + 12 * MIN)
    const fim = T0 + 27 * MIN
    const r = encerrarFase(e, fim, CONFIG_PADRAO, true)
    expect(r.sessao).toMatchObject({
      inicio: new Date(T0).toISOString(),
      fim: new Date(fim).toISOString(),
      duracaoSegundos: 25 * 60,
      ciclosPomodoro: 1,
      pausas: [{ inicio: new Date(T0 + 10 * MIN).toISOString(), fim: new Date(T0 + 12 * MIN).toISOString() }],
    })
    expect(r.sessao?.vinculo.concursoId).toBe('c1')
    expect(r.estado).toMatchObject({ fase: 'pausa', status: 'pronto', ciclosFeitos: 1, duracaoMs: 5 * MIN })
  })

  it('se o app estava fechado, a sessão termina no instante em que o tempo acabou, não "agora"', () => {
    const e = iniciar(estadoInicial(), T0)
    const r = encerrarFase(e, T0 + 3 * 3600_000, CONFIG_PADRAO, true)
    expect(r.sessao?.fim).toBe(new Date(T0 + 25 * MIN).toISOString())
    expect(r.sessao?.duracaoSegundos).toBe(25 * 60)
  })

  it('o quarto foco leva à pausa longa e zera o ciclo', () => {
    let e = { ...estadoInicial(), ciclosFeitos: 3 }
    e = iniciar(e, T0)
    const r = encerrarFase(e, T0 + 25 * MIN, CONFIG_PADRAO, true)
    expect(r.estado).toMatchObject({ fase: 'pausaLonga', ciclosFeitos: 0, duracaoMs: 15 * MIN })
  })

  it('encerrar antes do fim: registra só o que foi estudado, se passou de 1 minuto', () => {
    let e = iniciar(estadoInicial(), T0)
    const r = encerrarFase(e, T0 + 7 * MIN, CONFIG_PADRAO, false)
    expect(r.sessao).toMatchObject({ duracaoSegundos: 7 * 60, ciclosPomodoro: 0 })
    expect(r.estado).toMatchObject({ fase: 'foco', status: 'pronto', ciclosFeitos: 0 })

    e = iniciar(estadoInicial(), T0)
    expect(encerrarFase(e, T0 + 30_000, CONFIG_PADRAO, false).sessao).toBeNull()
  })

  it('encerrar pausado fecha a pausa aberta e não conta o tempo parado', () => {
    let e = iniciar(estadoInicial(), T0)
    e = pausar(e, T0 + 5 * MIN)
    const r = encerrarFase(e, T0 + 20 * MIN, CONFIG_PADRAO, false)
    expect(r.sessao?.duracaoSegundos).toBe(5 * 60)
    expect(r.sessao?.pausas[0].fim).toBe(new Date(T0 + 20 * MIN).toISOString())
  })

  it('pausa não gera sessão; pular a pausa volta ao foco', () => {
    let e = iniciar({ ...estadoInicial(), fase: 'pausa', duracaoMs: 5 * MIN }, T0)
    const r = encerrarFase(e, T0 + 5 * MIN, CONFIG_PADRAO, true)
    expect(r.sessao).toBeNull()
    expect(r.estado).toMatchObject({ fase: 'foco', status: 'pronto' })
  })

  it('aplicarConfig só muda a fase que ainda não começou', () => {
    const nova = { ...CONFIG_PADRAO, focoMinutos: 50 }
    expect(aplicarConfig(estadoInicial(), nova).duracaoMs).toBe(50 * MIN)
    const rodando = iniciar(estadoInicial(), T0)
    expect(aplicarConfig(rodando, nova)).toBe(rodando)
  })

  it('formata o relógio e lê o estado guardado com segurança', () => {
    expect(formatarRelogio(25 * MIN)).toBe('25:00')
    expect(formatarRelogio(61_500)).toBe('01:02')
    expect(lerEstado(null)).toBeNull()
    expect(lerEstado('{ruim')).toBeNull()
    expect(lerEstado('{"fase":"x"}')).toBeNull()
    const e = iniciar(estadoInicial(), T0)
    expect(lerEstado(JSON.stringify(e))).toEqual(e)
  })
})

describe('configuração', () => {
  it('não cria o registro ao ler; cria ao salvar e depois atualiza', async () => {
    const { repos } = banco()
    expect(await lerConfiguracao(repos.configuracao)).toBeUndefined()
    expect(await repos.configuracao.contar()).toBe(0)
    await salvarConfiguracao(repos.configuracao, { nomeExibicao: 'By' })
    await salvarConfiguracao(repos.configuracao, { tema: 'escuro' })
    const c = await lerConfiguracao(repos.configuracao)
    expect(c).toMatchObject({ nomeExibicao: 'By', tema: 'escuro' })
    expect(await repos.configuracao.contar()).toBe(1)
  })
})

describe('backup', () => {
  async function povoar() {
    const { db, repos } = banco()
    const concurso = await repos.concurso.criar({ nome: 'BB', instituicao: 'Banco do Brasil', banca: 'Cesgranrio' })
    const erro = await repos.erro.criar({ concursoId: concurso.id, enunciado: 'Quanto é "2+2"; ou =1+1?', alternativas: ['3', '4'], motivo: 'desatencao', data: '2026-11-20' })
    const apagado = await repos.concurso.criar({ nome: 'Apagado', instituicao: 'X' })
    await repos.concurso.remover(apagado.id)
    return { db, repos, concurso, erro }
  }

  it('exporta só registros ativos, sem estado de sincronização', async () => {
    const { db, concurso } = await povoar()
    const arq = await exportarBackup(db, new Date('2026-11-28T12:00:00Z'))
    expect(arq).toMatchObject({ app: 'studyflow', formato: 1, exportadoEm: '2026-11-28T12:00:00.000Z' })
    expect(arq.entidades.concurso).toHaveLength(1)
    expect(arq.entidades.concurso?.[0]).toMatchObject({ id: concurso.id, nome: 'BB' })
    expect(JSON.stringify(arq)).not.toContain('syncState')
    expect(arq.entidades.erro).toHaveLength(1)
    expect(arq.entidades.edital).toBeUndefined()
  })

  it('ida e volta: restaurar num aparelho vazio recria tudo, com ids e datas originais', async () => {
    const { db, concurso, erro } = await povoar()
    const texto = JSON.stringify(await exportarBackup(db))
    const { db: db2, repos: repos2 } = banco()
    const analise = await analisarBackup(db2, texto)
    expect(analise.totais).toMatchObject({ novos: 2, iguais: 0, diferentes: 0, invalidos: 0 })
    const r = await aplicarBackup(db2, analise, { substituir: false })
    expect(r).toEqual({ adicionados: 2, substituidos: 0, deixadosDeFora: 0 })
    const c2 = await repos2.concurso.obter(concurso.id)
    expect(c2).toMatchObject({ nome: 'BB', createdAt: concurso.createdAt, syncState: 'pending', version: 0 })
    expect((await repos2.erro.obter(erro.id))?.alternativas).toEqual(['3', '4'])
    expect(await db2.outbox.count()).toBe(2) // vai para a nuvem quando a sincronização existir
    // restaurar de novo: tudo igual, nada a fazer
    const de_novo = await analisarBackup(db2, texto)
    expect(de_novo.totais).toMatchObject({ novos: 0, iguais: 2 })
  })

  it('nunca sobrescreve em silêncio: registro diferente só é substituído se for pedido', async () => {
    const { db, repos, concurso } = await povoar()
    const texto = JSON.stringify(await exportarBackup(db))
    await repos.concurso.atualizar(concurso.id, { nome: 'BB (editado depois)' })
    const analise = await analisarBackup(db, texto)
    expect(analise.totais).toMatchObject({ diferentes: 1, iguais: 1, novos: 0 })

    const sem = await aplicarBackup(db, analise, { substituir: false })
    expect(sem).toEqual({ adicionados: 0, substituidos: 0, deixadosDeFora: 1 })
    expect((await repos.concurso.obter(concurso.id))?.nome).toBe('BB (editado depois)')

    const com = await aplicarBackup(db, analise, { substituir: true })
    expect(com.substituidos).toBe(1)
    expect((await repos.concurso.obter(concurso.id))?.nome).toBe('BB')
  })

  it('registro excluído aqui não ressuscita sem pedir', async () => {
    const { db, repos, concurso } = await povoar()
    const texto = JSON.stringify(await exportarBackup(db))
    // Registro já sincronizado (versão > 0) ganha marca de exclusão em vez de sumir de vez.
    await db.table('concurso').update(concurso.id, { version: 3 })
    await repos.concurso.remover(concurso.id)
    const analise = await analisarBackup(db, texto)
    expect(analise.totais.excluidosAqui).toBeGreaterThan(0)
    await aplicarBackup(db, analise, { substituir: false })
    expect(await repos.concurso.obter(concurso.id)).toBeUndefined()
    await aplicarBackup(db, analise, { substituir: true })
    expect((await repos.concurso.obter(concurso.id))?.nome).toBe('BB')
  })

  it('recusa arquivos que não são backup e ignora registros inválidos', async () => {
    const { db } = banco()
    await expect(analisarBackup(db, 'não é json')).rejects.toThrow(BackupInvalido)
    await expect(analisarBackup(db, '{"app":"outro"}')).rejects.toThrow('não é um backup do StudyFlow')
    await expect(analisarBackup(db, JSON.stringify({ app: 'studyflow', formato: 99, entidades: {} }))).rejects.toThrow('mais nova')
    const arq = {
      app: 'studyflow', formato: 1, exportadoEm: new Date().toISOString(),
      entidades: {
        concurso: [
          { id: novoUuid(), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), nome: 'Ok', instituicao: 'X' },
          { id: 'nao-e-uuid', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), nome: 'Ruim', instituicao: 'X' },
          { id: novoUuid(), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), instituicao: 'sem nome' },
        ],
        tabelaInventada: [{ a: 1 }],
      },
    }
    const a = await analisarBackup(db, JSON.stringify(arq))
    expect(a.totais).toMatchObject({ novos: 1, invalidos: 2 })
    expect(a.ignoradas).toEqual(['tabelaInventada'])
    const r = await aplicarBackup(db, a, { substituir: false })
    expect(r.adicionados).toBe(1)
  })

  it('CSV: ponto e vírgula, BOM, aspas escapadas e proteção contra fórmulas', async () => {
    const { db } = await povoar()
    const { csv, linhas } = await csvDaEntidade(db, 'erro')
    expect(linhas).toBe(1)
    expect(csv.startsWith('﻿id;')).toBe(true)
    expect(csv).toContain('"Quanto é ""2+2""; ou =1+1?"')
    expect(csv).toContain('3 | 4')
    const { csv: vazio, linhas: n } = await csvDaEntidade(db, 'edital')
    expect(n).toBe(0)
    expect(vazio).toBe('﻿')
  })

  it('nome do arquivo leva a data', () => {
    expect(nomeArquivo('json', new Date(2026, 10, 8))).toBe('studyflow-backup-2026-11-08.json')
    expect(nomeArquivo('csv', new Date(2026, 10, 8), 'erro')).toBe('studyflow-erro-2026-11-08.csv')
  })
})

describe('migração do banco (v1 → atual)', () => {
  it('mantém o deviceId e destrava a entidade meta (metas de estudo)', async () => {
    const nome = `teste-${novoUuid()}`
    const antigo = new Dexie(nome)
    antigo.version(1).stores(storesV1())
    await antigo.open()
    await antigo.table('meta').put({ chave: 'deviceId', valor: 'aparelho-antigo' })
    antigo.close()

    const db = new StudyFlowDB(nome)
    bancos.push(db)
    await db.open()
    expect((await db.metadados.get('deviceId'))?.valor).toBe('aparelho-antigo')
    const repos = criarRepositorios(db)
    const m = await repos.meta.criar({ tipo: 'horas_dia', valor: 2 })
    expect(m.deviceId).toBe('aparelho-antigo')
    expect((await repos.meta.listar()).map((x) => x.valor)).toEqual([2])
  })

  it('banco novo já nasce com as duas tabelas separadas', async () => {
    const { db, repos } = banco()
    await repos.meta.criar({ tipo: 'questoes_dia', valor: 30 })
    expect(await db.metadados.count()).toBe(1) // só o deviceId
    expect(await repos.meta.contar()).toBe(1)
  })
})
