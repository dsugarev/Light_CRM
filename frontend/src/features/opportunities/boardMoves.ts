import type { BoardCard, BoardData, StageSummary } from './opportunityValues'

/** Where a card can go: another open stage, or closed as won or lost. */
export type Target = { kind: 'stage'; stageId: string } | { kind: 'won' } | { kind: 'lost' }

/** A move or close as the board sends it; `from` is the card's stage before the change. */
export interface Change {
  card: BoardCard
  from: StageSummary
  target: Target
  undo?: boolean
}

/** The board after `cardId` moves to `target`: first in its new column, or gone when won.
 * Counts and totals are left to the server's answer, which follows at once. */
export function moveCard(board: BoardData, cardId: string, target: Target): BoardData {
  const card = board.columns.flatMap((c) => c.cards).find((c) => c.id === cardId)
  if (!card) return board
  return {
    ...board,
    columns: board.columns.map((column) => {
      const cards = column.cards.filter((c) => c.id !== cardId)
      if (target.kind === 'stage' && column.stage.id === target.stageId) cards.unshift(card)
      return { ...column, cards }
    }),
  }
}

export function parseTarget(id: string): Target | null {
  if (id === 'close:won') return { kind: 'won' }
  if (id === 'close:lost') return { kind: 'lost' }
  if (id.startsWith('stage:')) return { kind: 'stage', stageId: id.slice('stage:'.length) }
  return null
}

/** The board with `cardId` at `version`, after the server confirmed a change. */
export function withVersion(board: BoardData, cardId: string, version: number): BoardData {
  return {
    ...board,
    columns: board.columns.map((column) => ({
      ...column,
      cards: column.cards.map((c) => (c.id === cardId ? { ...c, version } : c)),
    })),
  }
}
