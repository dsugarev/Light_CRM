import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { ApiError } from '@/api/client'
import { useNotify } from '@/lib/notify'

import type { Opportunity } from './opportunityValues'

/** A button for the success toast (for example Undo). */
export interface ToastAction {
  label: string
  onClick: () => void
}

interface Options<V> {
  /** Shows the change at once (optimistic update); the server's answer then replaces it,
   * and a failure restores what was shown before. */
  optimistic?: (current: Opportunity, variables: V) => Opportunity
  /** A button for the success toast, built from the result and the opportunity before. */
  action?: (updated: Opportunity, before: Opportunity | undefined) => ToastAction | undefined
}

/**
 * A change to an opportunity. On success the cached opportunity is replaced and
 * lists, the board and organization counts refresh. On a version conflict the
 * server's current opportunity (409 `current`) is shown; other errors become a
 * translated toast unless the caller handles field errors.
 */
export function useOpportunityMutation<V>(
  opportunityId: string,
  mutationFn: (variables: V) => Promise<Opportunity>,
  successMessage: (opportunity: Opportunity) => string,
  { optimistic, action }: Options<V> = {},
) {
  const queryClient = useQueryClient()
  const { t } = useTranslation('opportunities')
  const notify = useNotify()
  const key = ['opportunities', opportunityId]
  return useMutation({
    mutationFn,
    onMutate: async (variables: V) => {
      const before = queryClient.getQueryData<Opportunity>(key)
      if (optimistic && before) {
        await queryClient.cancelQueries({ queryKey: key, exact: true })
        queryClient.setQueryData(key, optimistic(before, variables))
      }
      return { before }
    },
    onSuccess: async (opportunity, _variables, context) => {
      queryClient.setQueryData(key, opportunity)
      await queryClient.invalidateQueries({ queryKey: ['opportunities'], refetchType: 'active' })
      await queryClient.invalidateQueries({ queryKey: ['organizations'] })
      notify.success(successMessage(opportunity), action?.(opportunity, context.before))
    },
    onError: (error, _variables, context) => {
      if (error instanceof ApiError && error.code === 'conflict.version_mismatch') {
        queryClient.setQueryData(key, error.problem['current'])
        notify.error(error, t('toasts.conflict'))
        return
      }
      if (optimistic && context?.before) queryClient.setQueryData(key, context.before)
      if (!(error instanceof ApiError && error.errors.length > 0)) {
        notify.error(error)
      }
    },
  })
}
