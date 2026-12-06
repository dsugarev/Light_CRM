import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
} from '@dnd-kit/core'
import { CSS } from '@dnd-kit/utilities'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { api, call } from '@/api/client'
import { ErrorState } from '@/components/ErrorState'
import { Loading } from '@/components/Loading'
import { NativeSelect } from '@/components/NativeSelect'
import { PageHeader } from '@/components/PageHeader'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useNotify } from '@/lib/notify'
import { formatDay, formatMoney, formatNumber } from '@/lib/format'
import { useCan } from '@/lib/permissions'
import { useListParams } from '@/lib/useListParams'
import { useLocale } from '@/lib/useLocale'
import { cn } from '@/lib/utils'

import { filterBoard, isFiltering, type QuickFilter } from './boardFilter'
import { CloseForm } from './CloseForm'
import { stageName, type BoardCard, type BoardData, type StageSummary } from './opportunityValues'
import { moveCard, parseTarget, withVersion, type Change, type Target } from './boardMoves'
import { StaleBadge } from './StageBadge'

const GRIP = '⠿'
const EDIT_OWN = 'records.edit_own'

/** FR-OPP-03: Kanban of open stages with totals; drag (or choose) to move or close. */
export function BoardPage() {
  const { t } = useTranslation('opportunities')
  const locale = useLocale()
  const can = useCan()
  const notify = useNotify()
  const queryClient = useQueryClient()
  const list = useListParams({ sort: '', filters: ['owner_id', 'stale'] as const })
  // Loop 6: quick filter on the loaded cards, kept in the URL like other list state.
  const quick: QuickFilter = { text: list.q, staleOnly: list.filters.stale[0] === '1' }
  const filtering = isFiltering(quick)
  const [losing, setLosing] = useState<BoardCard | null>(null)
  const [moved, setMoved] = useState<string | null>(null)
  const mayMove = can(EDIT_OWN)
  // Only the server-side filter is part of the key; the quick filter works on loaded cards.
  const boardKey = ['opportunities', 'board', list.filters.owner_id.join(',')]
  // Loop 4: the moved card glows for a moment, so the eye can follow it.
  useEffect(() => {
    if (!moved) return
    const timer = setTimeout(() => {
      setMoved(null)
    }, 1500)
    return () => {
      clearTimeout(timer)
    }
  }, [moved])
  const board = useQuery({
    queryKey: boardKey,
    placeholderData: keepPreviousData,
    queryFn: () =>
      call(
        api.GET('/api/v1/opportunities/board', {
          params: {
            query: list.filters.owner_id.length ? { owner_id: list.filters.owner_id } : {},
          },
        }),
      ),
  })
  const change = useMutation({
    mutationFn: ({ card, target }: Change) => {
      const path = { params: { path: { opp_id: card.id } } }
      return target.kind === 'stage'
        ? call(
            api.POST('/api/v1/opportunities/{opp_id}/move', {
              ...path,
              body: { stage_id: target.stageId, version: card.version },
            }),
          )
        : call(
            api.POST('/api/v1/opportunities/{opp_id}/close', {
              ...path,
              body: { outcome: 'won', version: card.version },
            }),
          )
    },
    // Loop 4: the card moves at once (optimistic update); the server's answer then
    // refreshes the board, totals included. A failure puts the card back.
    onMutate: async ({ card, target }: Change) => {
      await queryClient.cancelQueries({ queryKey: boardKey })
      const before = queryClient.getQueryData<BoardData>(boardKey)
      if (before) queryClient.setQueryData(boardKey, moveCard(before, card.id, target))
      setMoved(target.kind === 'stage' ? card.id : null)
      return { before }
    },
    onSuccess: async (updated, { card, from, undo }) => {
      // The card already shows in its new column; give it the new version at once too.
      queryClient.setQueryData<BoardData>(boardKey, (current) =>
        current ? withVersion(current, card.id, updated.version) : current,
      )
      const message =
        updated.stage.stage_type === 'won'
          ? t('toasts.won')
          : t(undo ? 'toasts.movedBack' : 'toasts.stageChanged', {
              stage: stageName(updated.stage, locale),
            })
      // Undo for stage moves only: reopening a won deal is a Manager's action (FR-OPP-05).
      if (updated.stage.stage_type === 'open' && !undo) {
        notify.success(message, {
          label: t('board.undo'),
          onClick: () => {
            change.mutate({
              card: { ...card, version: updated.version },
              from: updated.stage,
              target: { kind: 'stage', stageId: from.id },
              undo: true,
            })
          },
        })
      } else {
        notify.success(message)
      }
      await queryClient.invalidateQueries({ queryKey: ['opportunities'] })
      await queryClient.invalidateQueries({ queryKey: ['organizations'] })
    },
    onError: async (error, _change, context) => {
      if (context?.before) queryClient.setQueryData(boardKey, context.before)
      setMoved(null)
      await queryClient.invalidateQueries({ queryKey: ['opportunities', 'board'] })
      notify.error(error)
    },
  })
  // Totals come from the server; while a move is on its way they are marked as updating.
  const settling = change.isPending || board.isFetching
  // A card whose change is on its way can't be moved again until the answer is in: a second
  // move would carry the old version and be refused (found by the end-to-end board journey).
  const saving = change.isPending ? change.variables.card.id : null
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor),
  )

  const cards = new Map(
    (board.data?.columns ?? []).flatMap((column) =>
      column.cards.map((card) => [card.id, { card, stage: column.stage }] as const),
    ),
  )
  const apply = (card: BoardCard, from: StageSummary, target: Target) => {
    if (target.kind === 'lost') {
      setLosing(card)
      return
    }
    if (target.kind === 'stage' && target.stageId === from.id) return
    change.mutate({ card, from, target })
  }
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    const found = cards.get(String(active.id))
    const target = over ? parseTarget(String(over.id)) : null
    if (found && target) apply(found.card, found.stage, target)
  }
  const targetName = (id: string | number | undefined) => {
    const target = id === undefined ? null : parseTarget(String(id))
    if (!target) return ''
    if (target.kind === 'won') return t('board.dropWon')
    if (target.kind === 'lost') return t('board.dropLost')
    const column = board.data?.columns.find((c) => c.stage.id === target.stageId)
    return column ? stageName(column.stage, locale) : ''
  }
  const cardName = (id: string | number) => cards.get(String(id))?.card.name ?? ''
  const announcements: Announcements = {
    onDragStart: ({ active }) => t('board.announce.start', { name: cardName(active.id) }),
    onDragOver: ({ active, over }) =>
      over
        ? t('board.announce.over', { name: cardName(active.id), target: targetName(over.id) })
        : t('board.announce.outside', { name: cardName(active.id) }),
    onDragEnd: ({ active, over }) =>
      over
        ? t('board.announce.dropped', { name: cardName(active.id), target: targetName(over.id) })
        : t('board.announce.cancelled', { name: cardName(active.id) }),
    onDragCancel: ({ active }) => t('board.announce.cancelled', { name: cardName(active.id) }),
  }

  const filtered = board.data ? filterBoard(board.data, quick) : null

  return (
    <section className="mx-auto flex max-w-[100rem] flex-col gap-4">
      <PageHeader
        title={t('board.title')}
        actions={
          <div className="flex items-center gap-2">
            <NativeSelect
              aria-label={t('list.owner')}
              value={list.filters.owner_id[0] ?? ''}
              onChange={(e) => {
                list.update({ owner_id: e.target.value || null })
              }}
              className="w-40"
            >
              <option value="">{t('list.everyone')}</option>
              <option value="me">{t('list.mine')}</option>
            </NativeSelect>
            <Link to="/opportunities" className={buttonVariants({ variant: 'outline' })}>
              {t('board.listView')}
            </Link>
            {can('records.create') ? (
              <Link to="/opportunities/new" className={buttonVariants()}>
                {t('list.new')}
              </Link>
            ) : null}
          </div>
        }
      />
      {/* Viewers can't move cards, so they get a reading help instead of drag instructions. */}
      <p className="text-sm text-muted-foreground">
        {t(mayMove ? 'board.help' : 'board.helpReadOnly')}
      </p>
      <div role="search" className="flex flex-wrap items-center gap-2">
        <Input
          type="search"
          aria-label={t('board.filter.label')}
          title={t('board.filter.label')}
          placeholder={t('board.filter.placeholder')}
          className="w-64"
          value={quick.text}
          onChange={(e) => {
            list.update({ q: e.target.value || null })
          }}
        />
        <Button
          type="button"
          variant={quick.staleOnly ? 'secondary' : 'outline'}
          aria-pressed={quick.staleOnly}
          onClick={() => {
            list.update({ stale: quick.staleOnly ? null : '1' })
          }}
        >
          {t('list.staleOnly')}
        </Button>
        {filtering ? (
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              list.update({ q: null, stale: null })
            }}
          >
            {t('board.filter.clear')}
          </Button>
        ) : null}
        <span role="status" className="text-sm text-muted-foreground">
          {filtering && filtered
            ? t('board.filter.shown', { shown: filtered.shown, total: filtered.total })
            : ''}
        </span>
      </div>
      {board.isError ? (
        <ErrorState
          error={board.error}
          onRetry={() => {
            void board.refetch()
          }}
        />
      ) : null}
      {board.data?.truncated ? (
        <Alert>
          <AlertDescription>{t('board.truncated')}</AlertDescription>
        </Alert>
      ) : null}
      {losing ? (
        <CloseForm
          opportunity={losing}
          outcome="lost"
          onDone={() => {
            setLosing(null)
          }}
        />
      ) : null}
      {board.data ? (
        <DndContext
          sensors={sensors}
          onDragEnd={onDragEnd}
          accessibility={{
            announcements,
            screenReaderInstructions: { draggable: t('board.announce.instructions') },
          }}
        >
          <BoardColumns
            data={filtered?.board ?? board.data}
            filtering={filtering}
            onChoose={apply}
            settling={settling}
            moved={moved}
            saving={saving}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <DropArea id="close:won" label={t('board.dropWon')} tone="won" />
            <DropArea id="close:lost" label={t('board.dropLost')} tone="lost" />
          </div>
        </DndContext>
      ) : board.isPending ? (
        <Loading />
      ) : null}
    </section>
  )
}

function BoardColumns({
  data,
  filtering,
  onChoose,
  settling,
  moved,
  saving,
}: {
  data: BoardData
  filtering: boolean
  onChoose: (card: BoardCard, from: StageSummary, target: Target) => void
  settling: boolean
  moved: string | null
  saving: string | null
}) {
  const { t } = useTranslation('opportunities')
  const locale = useLocale()
  const stages = data.columns.map((column) => column.stage)
  return (
    <div className="grid gap-3 overflow-x-auto md:grid-flow-col md:auto-cols-[minmax(16rem,1fr)]">
      {data.columns.map((column) => (
        <Column key={column.stage.id} stageId={column.stage.id}>
          <header className="flex flex-col gap-1 border-b pb-2">
            <h2 className="font-medium">{stageName(column.stage, locale)}</h2>
            <p
              className={cn(
                'text-xs text-muted-foreground transition-opacity duration-150',
                settling && 'opacity-60',
              )}
              aria-busy={settling}
              data-testid={`totals-${column.stage.id}`}
            >
              {t('board.totals', {
                count: column.count,
                countText: formatNumber(column.count, locale),
                total: formatMoney(column.total_amount, locale),
                weighted: formatMoney(column.weighted_amount, locale),
              })}
            </p>
            {filtering ? (
              <p className="text-xs font-medium text-primary">
                {t('board.filter.columnShown', { count: column.cards.length })}
              </p>
            ) : null}
          </header>
          <ul className="flex flex-col gap-2" aria-label={stageName(column.stage, locale)}>
            {column.cards.map((card) => (
              <Card
                key={card.id}
                card={card}
                stage={column.stage}
                stages={stages}
                onChoose={onChoose}
                highlight={card.id === moved}
                locked={card.id === saving}
              />
            ))}
          </ul>
        </Column>
      ))}
    </div>
  )
}

function Column({ stageId, children }: { stageId: string; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: `stage:${stageId}` })
  return (
    <div
      ref={setNodeRef}
      className={cn(
        // Loop 3: a brand edge on each column; the column a card is over turns peach.
        'flex min-h-48 flex-col gap-2 rounded-lg border border-t-[3px] border-t-primary/70 bg-muted/40 p-3 transition-colors duration-150',
        isOver && 'bg-accent/70 ring-2 ring-primary',
      )}
    >
      {children}
    </div>
  )
}

function DropArea({ id, label, tone }: { id: string; label: string; tone: 'won' | 'lost' }) {
  const { setNodeRef, isOver } = useDroppable({ id })
  return (
    <div
      ref={setNodeRef}
      data-testid={id}
      className={cn(
        'rounded-lg border-2 border-dashed p-4 text-center text-sm',
        'transition-colors duration-150',
        tone === 'won'
          ? 'border-success/60 text-success'
          : 'border-destructive/60 text-destructive',
        isOver && (tone === 'won' ? 'bg-success/10' : 'bg-destructive/10'),
      )}
    >
      {label}
    </div>
  )
}

function Card({
  card,
  stage,
  stages,
  onChoose,
  highlight,
  locked,
}: {
  card: BoardCard
  stage: StageSummary
  stages: StageSummary[]
  onChoose: (card: BoardCard, from: StageSummary, target: Target) => void
  highlight: boolean
  locked: boolean
}) {
  const { t } = useTranslation('opportunities')
  const locale = useLocale()
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: card.id,
    disabled: !card.can_edit || locked,
  })
  const style = { transform: CSS.Translate.toString(transform) }
  return (
    <li
      ref={setNodeRef}
      style={style}
      className={cn(
        // Loop 3: cards lift on hover and tilt slightly while dragged.
        'flex flex-col gap-1 rounded-md border bg-card p-3 text-sm shadow-xs transition-[box-shadow,border-color] duration-150 hover:border-primary/40 hover:shadow-md',
        card.can_edit && 'cursor-grab active:cursor-grabbing',
        isDragging && 'z-10 rotate-1 opacity-90 shadow-lg ring-1 ring-primary/40',
        highlight && 'animate-in border-primary ring-2 ring-primary/50 duration-300 zoom-in-95',
      )}
      data-moved={highlight || undefined}
      aria-busy={locked || undefined}
      data-testid={`card-${card.id}`}
    >
      <div className="flex items-start justify-between gap-2">
        <Link to={`/opportunities/${card.id}`} className="font-medium hover:underline">
          {card.name}
        </Link>
        {card.can_edit ? (
          <button
            type="button"
            className="rounded px-1 text-muted-foreground hover:bg-muted"
            aria-label={t('board.dragHandle', { name: card.name })}
            {...attributes}
            {...listeners}
          >
            {GRIP}
          </button>
        ) : null}
      </div>
      <span className="text-muted-foreground">{card.organization.name}</span>
      <span className="flex flex-wrap items-center gap-2">
        {card.amount ? <span>{formatMoney(card.amount, locale)}</span> : null}
        {card.expected_close_date ? (
          <span className="text-xs text-muted-foreground">
            {formatDay(card.expected_close_date, locale)}
          </span>
        ) : null}
        {card.is_stale ? <StaleBadge /> : null}
      </span>
      <span className="text-xs text-muted-foreground">{card.owner.full_name}</span>
      {card.can_edit ? (
        <NativeSelect
          aria-label={t('board.moveCard', { name: card.name })}
          value=""
          disabled={locked}
          className="mt-1 h-8 text-xs"
          onChange={(e) => {
            const target = parseTarget(e.target.value)
            if (target) onChoose(card, stage, target)
          }}
        >
          <option value="">{t('board.moveTo')}</option>
          {stages
            .filter((s) => s.id !== stage.id)
            .map((s) => (
              <option key={s.id} value={`stage:${s.id}`}>
                {stageName(s, locale)}
              </option>
            ))}
          <option value="close:won">{t('board.dropWon')}</option>
          <option value="close:lost">{t('board.dropLost')}</option>
        </NativeSelect>
      ) : null}
    </li>
  )
}
