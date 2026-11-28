import { describe, expect, it } from 'vitest'
import { escreverRecorrencia, itensDoPeriodo, lembretesDevidos, lerRecorrencia, ocorrencias } from '../src/services/calendario'
import { montarCsv } from '../src/services/backup'
import { intervaloDoPeriodo, mediaPorDiaEstudado, resumoRevisoes, segundosPorCategoria, segundosPorDia, segundosPorSemana } from '../src/services/relatorios'

const iso = (a: number, m: number, d: number, h = 9, min = 0) => new Date(a, m - 1, d, h, min).toISOString()

describe('recorrência', () => {
  it('sem regra: só a data do evento, se estiver no intervalo', () => {
    expect(ocorrencias(iso(2026, 12, 5), undefined, '2026-12-01', '2026-12-31')).toEqual(['2026-12-05'])
    expect(ocorrencias(iso(2026, 12, 5), undefined, '2026-12-06', '2026-12-31')).toEqual([])
  })
  it('semanal repete a cada 7 dias e respeita o início da janela', () => {
    expect(ocorrencias(iso(2026, 12, 1), 'FREQ=WEEKLY', '2026-12-10', '2026-12-31')).toEqual(['2026-12-15', '2026-12-22', '2026-12-29'])
  })
  it('mensal no dia 31 não "arrasta" os meses seguintes', () => {
    expect(ocorrencias(iso(2026, 1, 31), 'FREQ=MONTHLY', '2026-01-01', '2026-04-30')).toEqual(['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30'])
  })
  it('UNTIL encerra a série (inclusive)', () => {
    expect(ocorrencias(iso(2026, 12, 1), 'FREQ=DAILY;UNTIL=20261203', '2026-12-01', '2026-12-31')).toEqual(['2026-12-01', '2026-12-02', '2026-12-03'])
  })
  it('lê e escreve o subconjunto suportado; regra desconhecida vira null', () => {
    expect(lerRecorrencia('FREQ=WEEKLY;UNTIL=20270101')).toEqual({ freq: 'WEEKLY', ate: '2027-01-01' })
    expect(lerRecorrencia('FREQ=HOURLY')).toBeNull()
    expect(lerRecorrencia(undefined)).toBeNull()
    expect(escreverRecorrencia({ freq: 'DAILY', ate: '2027-01-01' })).toBe('FREQ=DAILY;UNTIL=20270101')
    expect(escreverRecorrencia(null)).toBeUndefined()
  })
})

describe('itensDoPeriodo', () => {
  const fontes = {
    concursos: [{ id: 'c1', nome: 'BB' }],
    aulas: [
      { id: 'a1', concursoId: 'c1', titulo: 'SFN', dataPrevista: '2026-12-10', status: 'nao_iniciada' },
      { id: 'a2', concursoId: 'c1', titulo: 'Sem data', status: 'nao_iniciada' },
      { id: 'a3', concursoId: 'c1', titulo: 'Fora', dataPrevista: '2027-02-01', status: 'nao_iniciada' },
    ],
    cursos: [{ id: 'u1', nome: 'Eng. Software' }],
    disciplinasCurso: [{ id: 'd1', nome: 'Algoritmos' }],
    atividades: [
      { id: 't1', cursoId: 'u1', disciplinaCursoId: 'd1', tipo: 'prova' as const, titulo: 'Prova 1', prazo: iso(2026, 12, 10, 14), concluida: false },
      { id: 't2', cursoId: 'u1', disciplinaCursoId: 'd1', tipo: 'trabalho' as const, titulo: 'Trabalho', prazo: iso(2026, 12, 12, 23, 59), concluida: true },
      { id: 't3', cursoId: 'u1', disciplinaCursoId: 'd1', tipo: 'aula' as const, titulo: 'Sem prazo', concluida: false },
    ],
    sessoes: [{ id: 's1', inicio: iso(2026, 12, 10, 8), duracaoSegundos: 1500, categoria: 'concurso' }],
    eventos: [
      { id: 'e1', titulo: 'Simulado', inicio: iso(2026, 12, 10, 19), diaInteiro: false, categoria: 'simulado' },
      { id: 'e2', titulo: 'Aniversário', inicio: iso(2026, 12, 20, 0), diaInteiro: true, categoria: 'pessoal', recorrencia: 'FREQ=YEARLY' },
    ],
  }
  const itens = itensDoPeriodo(fontes, '2026-12-01', '2026-12-31')

  it('junta aulas, atividades, sessões e eventos; ignora o que não tem data ou está fora', () => {
    expect(itens.map((i) => i.titulo)).toEqual(['SFN', 'Sessão de estudo', 'Prova 1', 'Simulado', 'Trabalho', 'Aniversário'])
  })
  it('ordena por dia e hora, e itens sem hora vêm antes dos com hora no mesmo dia', () => {
    const dia10 = itens.filter((i) => i.dia === '2026-12-10').map((i) => i.titulo)
    expect(dia10).toEqual(['SFN', 'Sessão de estudo', 'Prova 1', 'Simulado'])
  })
  it('classifica grupos e guarda o link de origem', () => {
    const por = Object.fromEntries(itens.map((i) => [i.titulo, i]))
    expect(por['Prova 1'].grupo).toBe('prova')
    expect(por['Simulado'].grupo).toBe('prova')
    expect(por['Trabalho'].grupo).toBe('prazo')
    expect(por['Trabalho'].concluido).toBe(true)
    expect(por['Aniversário'].grupo).toBe('pessoal')
    expect(por['Aniversário'].hora).toBeUndefined()
    expect(por['SFN'].link).toBe('/concursos/c1?aba=cronogramas')
    expect(por['Prova 1'].link).toBe('/faculdade/u1')
    expect(por['Simulado'].eventoId).toBe('e1')
  })
  it('evento anual aparece de novo no ano seguinte, com chave única', () => {
    const dois = itensDoPeriodo(fontes, '2026-12-01', '2027-12-31').filter((i) => i.titulo === 'Aniversário')
    expect(dois.map((i) => i.dia)).toEqual(['2026-12-20', '2027-12-20'])
    expect(new Set(dois.map((i) => i.chave)).size).toBe(2)
  })
  it('sem registros, nada aparece', () => {
    expect(itensDoPeriodo({ ...fontes, aulas: [], atividades: [], sessoes: [], eventos: [] }, '2026-12-01', '2026-12-31')).toEqual([])
  })
})

describe('lembretes', () => {
  const ev = [{ id: 'e1', titulo: 'Prova', inicio: iso(2026, 12, 10, 14), diaInteiro: false, lembreteMinutosAntes: 30 }]
  it('dispara só dentro da janela [início − lembrete, início)', () => {
    expect(lembretesDevidos(ev, new Date(2026, 11, 10, 13, 20))).toEqual([])
    expect(lembretesDevidos(ev, new Date(2026, 11, 10, 13, 40))).toHaveLength(1)
    expect(lembretesDevidos(ev, new Date(2026, 11, 10, 14, 0))).toEqual([])
  })
  it('chave inclui o dia (recorrente avisa uma vez por dia) e dia inteiro não avisa', () => {
    const r = [{ ...ev[0], recorrencia: 'FREQ=DAILY' }]
    expect(lembretesDevidos(r, new Date(2026, 11, 11, 13, 40))[0].chave).toBe('e1-2026-12-11')
    expect(lembretesDevidos([{ ...ev[0], diaInteiro: true }], new Date(2026, 11, 10, 13, 40))).toEqual([])
  })
})

describe('relatórios', () => {
  it('períodos incluem hoje', () => {
    expect(intervaloDoPeriodo('7d', '2026-12-10')).toEqual({ inicio: '2026-12-04', fim: '2026-12-10' })
    expect(intervaloDoPeriodo('30d', '2026-12-10').inicio).toBe('2026-11-11')
    expect(intervaloDoPeriodo('mes', '2026-12-10')).toEqual({ inicio: '2026-12-01', fim: '2026-12-10' })
    expect(intervaloDoPeriodo('tudo', '2026-12-10')).toEqual({ fim: '2026-12-10' })
  })
  const s = [
    { inicio: iso(2026, 12, 7, 8), duracaoSegundos: 1800, categoria: 'concurso' },
    { inicio: iso(2026, 12, 7, 20), duracaoSegundos: 600, categoria: 'idioma' },
    { inicio: iso(2026, 12, 9, 8), duracaoSegundos: 3000, categoria: 'concurso' },
    { inicio: iso(2026, 12, 14, 8), duracaoSegundos: 900, categoria: 'faculdade' },
  ]
  it('agrupa por dia, semana (segunda) e categoria', () => {
    expect(segundosPorDia(s)).toEqual([{ dia: '2026-12-07', segundos: 2400 }, { dia: '2026-12-09', segundos: 3000 }, { dia: '2026-12-14', segundos: 900 }])
    expect(segundosPorSemana(s)).toEqual([{ semana: '2026-12-07', segundos: 5400 }, { semana: '2026-12-14', segundos: 900 }])
    expect(segundosPorCategoria(s)[0]).toEqual({ categoria: 'concurso', segundos: 4800 })
  })
  it('média só conta dias estudados; vazio é null', () => {
    expect(mediaPorDiaEstudado(s)).toEqual({ dias: 3, mediaSegundos: 2100 })
    expect(mediaPorDiaEstudado([])).toEqual({ dias: 0, mediaSegundos: null })
  })
  it('resumo de revisões', () => {
    const r = resumoRevisoes(['errei', 'bom', 'bom', 'facil', 'dificil', 'xyz'])
    expect(r.total).toBe(5)
    expect(r.porNota).toEqual({ errei: 1, dificil: 1, bom: 2, facil: 1 })
    expect(r.taxaLembranca).toBe(60)
    expect(resumoRevisoes([]).taxaLembranca).toBeNull()
  })
})

describe('montarCsv', () => {
  it('usa ; e BOM, aspas quando preciso, e protege contra fórmula', () => {
    const csv = montarCsv(['a', 'b'], [['=1+1', 'x;y'], [3, null]])
    expect(csv.startsWith('﻿')).toBe(true)
    expect(csv).toContain("'=1+1;\"x;y\"")
    expect(csv.split('\r\n')[2]).toBe('3;')
  })
})
