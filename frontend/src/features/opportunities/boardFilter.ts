import type { BoardCard, BoardData } from './opportunityValues'

/** The board's quick filter (loop 6): words to find, and whether only stale deals show. */
export interface QuickFilter {
  text: string
  staleOnly: boolean
}

export const NO_FILTER: QuickFilter = { text: '', staleOnly: false }

export function isFiltering(filter: QuickFilter): boolean {
  return filter.text.trim() !== '' || filter.staleOnly
}

/** Every word must appear in the card's name, organization or owner, in any case. */
export function cardMatches(card: BoardCard, filter: QuickFilter): boolean {
  if (filter.staleOnly && !card.is_stale) return false
  const words = filter.text.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return true
  const haystack = [card.name, card.organization.name, card.owner.full_name]
    .join(' ')
    .toLocaleLowerCase()
  return words.every((word) => haystack.includes(word))
}

/**
 * The board with only the matching cards. Filtering happens in the browser on the cards
 * already loaded, so it answers as you type; the column totals stay the server's, for the
 * whole column, and `shown` says how many cards each column still shows.
 */
export function filterBoard(
  data: BoardData,
  filter: QuickFilter,
): { board: BoardData; shown: number; total: number } {
  if (!isFiltering(filter)) {
    const total = data.columns.reduce((sum, column) => sum + column.cards.length, 0)
    return { board: data, shown: total, total }
  }
  let shown = 0
  let total = 0
  const columns = data.columns.map((column) => {
    const cards = column.cards.filter((card) => cardMatches(card, filter))
    shown += cards.length
    total += column.cards.length
    return { ...column, cards }
  })
  return { board: { ...data, columns }, shown, total }
}
