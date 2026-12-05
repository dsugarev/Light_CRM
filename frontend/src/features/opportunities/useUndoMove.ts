import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { api, ApiError, call } from '@/api/client'
import { useNotify } from '@/lib/notify'
import { useLocale } from '@/lib/useLocale'

import { stageName, type Opportunity } from './opportunityValues'
import type { ToastAction } from './useOpportunityMutation'

/**
 * Loop 5: Undo for a stage move, as on the board. Builds the toast's Undo button, which moves
 * the opportunity back to its stage before, with the version the server returned. Only for a
 * move between open stages. The call doesn't depend on the component that made the move, so
 * Undo works after the page has re-rendered.
 */
export function useUndoMove() {
  const { t } = useTranslation('opportunities')
  const locale = useLocale()
  const queryClient = useQueryClient()
  const notify = useNotify()
  return (updated: Opportunity, before: Opportunity | undefined): ToastAction | undefined => {
    if (!before || before.stage.id === updated.stage.id) return undefined
    if (before.stage.stage_type !== 'open' || updated.stage.stage_type !== 'open') return undefined
    const key = ['opportunities', updated.id]
    return {
      label: t('board.undo'),
      onClick: () => {
        call(
          api.POST('/api/v1/opportunities/{opp_id}/move', {
            params: { path: { opp_id: updated.id } },
            body: { stage_id: before.stage.id, version: updated.version },
          }),
        ).then(
          async (back) => {
            queryClient.setQueryData(key, back)
            await queryClient.invalidateQueries({
              queryKey: ['opportunities'],
              refetchType: 'active',
            })
            await queryClient.invalidateQueries({ queryKey: ['organizations'] })
            notify.success(t('toasts.movedBack', { stage: stageName(back.stage, locale) }))
          },
          (error: unknown) => {
            if (error instanceof ApiError && error.code === 'conflict.version_mismatch') {
              queryClient.setQueryData(key, error.problem['current'])
              notify.error(error, t('toasts.conflict'))
              return
            }
            notify.error(error)
          },
        )
      },
    }
  }
}
