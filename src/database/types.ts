export type Priority = 'high' | 'medium' | 'low'
export type Confidence = 'weak' | 'average' | 'strong'
export type Stage = 0 | 1 | 2 | 3 | 4
export type EventType = 'advance' | 'manual' | 'backward' | 'reset'
export type PlanStatus = 'planned' | 'studied' | 'not_completed' | 'carried_forward'
export type Theme = 'light' | 'dark' | 'system'

export interface ProfileRow {
  id: string; display_name: string | null; email: string | null; avatar_url: string | null
  faculty_id: string | null; program_id: string | null; semester_id: string | null; created_at: string; updated_at: string
}
export interface SettingsRow {
  user_id: string; theme: Theme; stage_colors: Record<string, string>; revision_intervals: number[]
  daily_target_minutes: number; timezone: string | null; updated_at?: string
}
export interface ProgressRow {
  id?: string; user_id?: string; semester_id: string; subject_id: string; unit_id: string; topic_id: string; subtopic_id: string
  stage: Stage; priority: Priority; confidence: Confidence
  last_studied_at: string | null; next_revision_date: string | null; completed_at: string | null
  version: number; created_at?: string; updated_at: string | null
}
export interface HistoryRow {
  id: string; subtopic_id: string; subject_id: string; semester_id: string; from_stage: Stage; to_stage: Stage
  event_type: EventType; client_event_id: string; occurred_at: string
}
export interface PlanItemRow {
  id: string; plan_id: string; semester_id: string; plan_date: string
  subject_id: string; unit_id: string; topic_id: string; subtopic_id: string
  status: PlanStatus; studied_at: string | null; sort_order: number; created_at?: string; updated_at?: string
}
export interface SessionRow {
  id?: string; client_id: string; semester_id: string; subject_id: string | null
  started_at: string; ended_at: string; duration_seconds: number; session_date: string
}
