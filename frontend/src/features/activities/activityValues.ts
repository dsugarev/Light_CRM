import type { Schemas } from '@/api/client'

export type Activity = Schemas['ActivityOut']
export type TimelineItem = Schemas['TimelineItem']
export const ACTIVITY_TYPES = ['note', 'call', 'meeting', 'email', 'task'] as const
export type ActivityType = (typeof ACTIVITY_TYPES)[number]

/** The record a timeline or a new activity belongs to. */
export interface RecordRef {
  kind: 'lead' | 'opportunity' | 'organization' | 'contact'
  id: string
}

/** `datetime-local` input value (browser time) to an ISO timestamp, or null. */
export function toIso(local: string): string | null {
  if (!local) return null
  const date = new Date(local)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

/** Loop 4: one-click due times for a new task, in browser time. */
export const DUE_PRESETS = ['today', 'tomorrow', 'nextWeek'] as const
export type DuePreset = (typeof DUE_PRESETS)[number]

/** `datetime-local` value for a preset: today 17:00, tomorrow 09:00, in 7 days 09:00. */
export function duePresetValue(preset: DuePreset, now = new Date()): string {
  const date = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  if (preset === 'today') date.setHours(17)
  else {
    date.setDate(date.getDate() + (preset === 'tomorrow' ? 1 : 7))
    date.setHours(9)
  }
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${String(date.getFullYear())}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:00`
}
