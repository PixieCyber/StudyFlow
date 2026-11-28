import { StudyFlowDB } from './db'

/** Banco local único do aplicativo (IndexedDB). */
export const db = new StudyFlowDB()
export { StudyFlowDB }
export * from './types'
