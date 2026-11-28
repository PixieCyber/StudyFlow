import { z } from 'zod'

/** Data e hora ISO 8601 com fuso (ex.: 2026-11-28T16:27:00.000Z). */
export const isoDateTime = z.iso.datetime({ offset: true })
/** Data ISO 8601 sem hora (ex.: 2026-11-28). */
export const isoDate = z.iso.date()

export const estadosSync = ['synced', 'pending', 'conflict', 'error'] as const
export type EstadoSync = (typeof estadosSync)[number]

/**
 * Campos de controle presentes em toda entidade.
 * `version` só é incrementada pelo servidor; o aparelho guarda a última versão conhecida.
 */
export const envelopeSchema = z.object({
  id: z.uuid(),
  createdAt: isoDateTime,
  updatedAt: isoDateTime,
  version: z.number().int().min(0),
  /** Tombstone: preenchido quando o registro foi excluído. */
  deletedAt: isoDateTime.nullable(),
  deviceId: z.uuid(),
})
export type Envelope = z.infer<typeof envelopeSchema>
