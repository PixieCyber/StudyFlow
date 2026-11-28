import { z } from 'zod'

export const statusTopico = z.enum(['nao_iniciado', 'em_andamento', 'concluido', 'revisar'])
export const statusAula = z.enum(['nao_iniciada', 'em_andamento', 'concluida'])
export const situacaoConcurso = z.enum(['planejado', 'em_andamento', 'aguardando_prova', 'concluido'])
export const motivoErro = z.enum([
  'falta_conhecimento',
  'interpretacao',
  'desatencao',
  'confusao_conceitos',
  'falta_tempo',
  'erro_calculo',
  'memorizacao_insuficiente',
])
export const situacaoRevisaoErro = z.enum(['pendente', 'revisado', 'dominado'])
export const dificuldade = z.enum(['facil', 'media', 'dificil'])
export const notaRevisao = z.enum(['errei', 'dificil', 'bom', 'facil'])
export const categoriaEvento = z.enum([
  'aula',
  'sessao_estudo',
  'revisao',
  'prova',
  'simulado',
  'trabalho',
  'meta',
  'pessoal',
])
export const tipoAtividade = z.enum(['aula', 'trabalho', 'prova'])
export const tipoCurso = z.enum(['graduacao', 'livre'])
export const tipoNotaIdioma = z.enum(['gramatica', 'exercicio', 'anotacao'])
export const categoriaSessao = z.enum(['concurso', 'faculdade', 'curso', 'idioma', 'outro'])
export const tipoMeta = z.enum(['horas_dia', 'horas_semana', 'questoes_dia', 'revisoes_dia'])
export const tema = z.enum(['claro', 'escuro', 'sistema'])
