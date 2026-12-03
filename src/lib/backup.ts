
import type {
  HistoryRow,
  PlanItemRow,
  ProgressRow,
  SettingsRow,
} from '../database/types'

export const BACKUP_FORMAT = 'exam-tracker-backup'
export const BACKUP_VERSION = 1

export interface BackupFile {
  format: typeof BACKUP_FORMAT
  version: number
  exportedAt: string
  progress: ProgressRow[]
  revisionHistory: HistoryRow[]
  planItems: PlanItemRow[]
  settings: (
    Pick<SettingsRow, 'theme' | 'stage_colors' | 'revision_intervals'> & {
      updated_at?: string
    }
  ) | null
}

const isObj = (
  v: unknown,
): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

const str = (v: unknown): v is string =>
  typeof v === 'string' && v.trim().length > 0

const uuidRe =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const dateRe = /^\d{4}-\d{2}-\d{2}$/

const iso = (v: unknown) =>
  typeof v === 'string' && !Number.isNaN(Date.parse(v))

const inSet = (v: unknown, set: string[]) =>
  typeof v === 'string' && set.includes(v)

const stageOk = (v: unknown) =>
  Number.isInteger(v) &&
  (v as number) >= 0 &&
  (v as number) <= 4

export function validateBackup(
  raw: unknown,
): { ok: true; data: BackupFile } | { ok: false; errors: string[] } {
  const errors: string[] = []

  if (!isObj(raw)) {
    return { ok: false, errors: ['File is not a backup object.'] }
  }

  if (raw.format !== BACKUP_FORMAT) {
    errors.push('Not an Exam Tracker backup (format mismatch).')
  }

  if (raw.version !== BACKUP_VERSION) {
    errors.push(`Unsupported backup version ${String(raw.version)}.`)
  }

  const arr = (k: string) => {
    const v = raw[k]

    if (!Array.isArray(v)) {
      errors.push(`"${k}" must be a list.`)
      return [] as unknown[]
    }

    return v
  }

  const ids = (r: unknown) =>
    isObj(r) &&
    str(r.semester_id) &&
    str(r.subject_id) &&
    str(r.subtopic_id)

  arr('progress').forEach((r, i) => {
    if (
      !(
        isObj(r) &&
        ids(r) &&
        str(r.unit_id) &&
        str(r.topic_id) &&
        stageOk(r.stage) &&
        inSet(r.confidence, ['weak', 'average', 'strong']) &&
        (r.last_studied_at == null || iso(r.last_studied_at)) &&
        (
          r.next_revision_date == null ||
          (
            typeof r.next_revision_date === 'string' &&
            dateRe.test(r.next_revision_date)
          )
        )
      )
    ) {
      errors.push(`progress[${i}] is invalid.`)
    }
  })

  arr('revisionHistory').forEach((r, i) => {
    if (
      !(
        isObj(r) &&
        ids(r) &&
        stageOk(r.from_stage) &&
        stageOk(r.to_stage) &&
        inSet(r.event_type, ['advance', 'manual', 'backward', 'reset']) &&
        typeof r.client_event_id === 'string' &&
        uuidRe.test(r.client_event_id) &&
        iso(r.occurred_at)
      )
    ) {
      errors.push(`revisionHistory[${i}] is invalid.`)
    }
  })

  arr('planItems').forEach((r, i) => {
    if (
      !(
        isObj(r) &&
        ids(r) &&
        str(r.unit_id) &&
        str(r.topic_id) &&
        typeof r.plan_date === 'string' &&
        dateRe.test(r.plan_date) &&
        inSet(r.status, [
          'planned',
          'studied',
          'not_completed',
          'carried_forward',
        ])
      )
    ) {
      errors.push(`planItems[${i}] is invalid.`)
    }
  })

  if (raw.settings != null) {
    const s = raw.settings

    if (
      !(
        isObj(s) &&
        inSet(s.theme, ['light', 'dark', 'system']) &&
        Array.isArray(s.revision_intervals) &&
        s.revision_intervals.length === 3 &&
        s.revision_intervals.every(
          (n) => Number.isInteger(n) && n >= 0 && n <= 365,
        ) &&
        isObj(s.stage_colors)
      )
    ) {
      errors.push('settings are invalid.')
    }
  }

  return errors.length
    ? { ok: false, errors: errors.slice(0, 8) }
    : { ok: true, data: raw as unknown as BackupFile }
}

/** Decides which backup progress rows may be applied without overwriting newer server data. */
export function planProgressMerge(
  backup: ProgressRow[],
  server: Map<string, ProgressRow>,
) {
  const apply: ProgressRow[] = []
  const skipped: ProgressRow[] = []

  for (const b of backup) {
    const s = server.get(b.subtopic_id)

    const newer =
      !s ||
      !s.updated_at ||
      (
        b.updated_at != null &&
        Date.parse(b.updated_at) > Date.parse(s.updated_at)
      )

    ;(newer ? apply : skipped).push(b)
  }

  return { apply, skipped }
}
