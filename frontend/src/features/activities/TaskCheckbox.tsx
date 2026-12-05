import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { api, call } from '@/api/client'
import { useMe } from '@/features/auth/useMe'
import { useCanEditOwned } from '@/features/auth/useOwnership'
import { useNotify } from '@/lib/notify'

import type { Activity } from './activityValues'
import { refreshActivities, useActivityMutation } from './useActivityMutation'

/**
 * FR-ACT-02: the owner (Owner+) or the assignee marks a task done or not done.
 * Loop 4: the box shows the new state at once and goes back if the server refuses; after
 * completing, the toast offers Undo, which reopens the task with the returned version. Undo
 * works even when the task has left the list (My tasks hides done tasks).
 */
export function TaskCheckbox({ task }: { task: Activity }) {
  const { t } = useTranslation('activities')
  const { data: me } = useMe()
  const canEdit = useCanEditOwned()
  const queryClient = useQueryClient()
  const notify = useNotify()
  const [shown, setShown] = useState<boolean | null>(null)
  const allowed = canEdit(task.owner.id) || (me !== undefined && task.assignee?.id === me?.id)
  const path = { params: { path: { activity_id: task.id } }, body: { version: task.version } }
  const undoComplete = (done: Activity) => ({
    label: t('task.undo'),
    onClick: () => {
      call(
        api.POST('/api/v1/activities/{activity_id}/reopen', {
          params: { path: { activity_id: done.id } },
          body: { version: done.version },
        }),
      ).then(
        async () => {
          await refreshActivities(queryClient)
          notify.success(t('toasts.reopened'))
        },
        (error: unknown) => {
          notify.error(error)
        },
      )
    },
  })
  const toggle = useActivityMutation(
    () =>
      task.is_done
        ? call(api.POST('/api/v1/activities/{activity_id}/reopen', path))
        : call(api.POST('/api/v1/activities/{activity_id}/complete', path)),
    task.is_done ? t('toasts.reopened') : t('toasts.completed'),
    task.is_done ? {} : { action: undoComplete },
  )
  return (
    <input
      type="checkbox"
      aria-label={t('task.done', { subject: task.subject })}
      checked={shown ?? task.is_done}
      disabled={!allowed || toggle.isPending}
      className="transition-transform duration-150 checked:scale-110"
      onChange={() => {
        setShown(!task.is_done)
        toggle.mutate(undefined, {
          onSettled: () => {
            setShown(null)
          },
        })
      }}
    />
  )
}
