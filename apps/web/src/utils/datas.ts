import { format, parseISO } from 'date-fns'
import { ptBR } from 'date-fns/locale'

/** Data de hoje no fuso do aparelho, no formato yyyy-MM-dd. */
export function hojeISO(): string {
  return format(new Date(), 'yyyy-MM-dd')
}

export function dataCurta(iso?: string): string {
  return iso ? format(parseISO(iso), "d 'de' MMM", { locale: ptBR }) : ''
}

export function dataMedia(iso?: string): string {
  return iso ? format(parseISO(iso), "d 'de' MMM 'de' yyyy", { locale: ptBR }) : ''
}
