import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'

import type { components } from '@/api/schema'
import {
  OPPORTUNITY,
  ORG,
  PIPELINE,
  REP_ME,
  referenceLists,
  signedInAs,
  STAGES,
  summary,
} from '@/test/fixtures'
import { renderApp } from '@/test/render'
import { server } from '@/test/server'

import { cardMatches, filterBoard, NO_FILTER } from './boardFilter'

// Loop 6: a quick filter on the board narrows the cards as you type (owner decision
// 2026-12-06), in the browser, without another server call.

type Schemas = components['schemas']
const OPEN = STAGES.filter((s) => s.stage_type === 'open')

function card(id: string, name: string, extra: Partial<Schemas['BoardCard']> = {}) {
  return {
    id,
    name,
    organization: { id: ORG.id, name: ORG.name },
    amount: '1000.00',
    expected_close_date: null,
    owner: OPPORTUNITY.owner,
    is_stale: false,
    can_edit: true,
    version: 1,
    ...extra,
  } satisfies Schemas['BoardCard']
}

const BRANCH = card('01930000-0000-7000-8000-00000000b001', 'Branch connectivity')
const FIBRE = card('01930000-0000-7000-8000-00000000b002', 'Fibre backbone', { is_stale: true })
const MOBILE = card('01930000-0000-7000-8000-00000000b003', 'Mobile fleet')

const BOARD: Schemas['Board'] = {
  pipeline_id: PIPELINE.id,
  currency: 'EUR',
  truncated: false,
  columns: OPEN.map((stage, index) => {
    const cards = index === 0 ? [BRANCH, FIBRE] : index === 1 ? [MOBILE] : []
    return {
      stage: summary(stage),
      count: cards.length,
      total_amount: '0.00',
      weighted_amount: '0.00',
      cards,
    }
  }),
}

function names() {
  return screen
    .queryAllByRole('link')
    .map((link) => link.textContent)
    .filter((text) => [BRANCH.name, FIBRE.name, MOBILE.name].some((name) => name === text))
}

let boardCalls = 0
beforeEach(() => {
  boardCalls = 0
  referenceLists()
  signedInAs(REP_ME)
  server.use(
    http.get('*/api/v1/opportunities/board', () => {
      boardCalls += 1
      return HttpResponse.json(BOARD)
    }),
  )
})

describe('FR-OPP-03 board quick filter (loop 6)', () => {
  it('FR-OPP-03 typing narrows the cards at once, without asking the server again', async () => {
    const { router } = await renderApp('/opportunities/board')
    await screen.findByRole('link', { name: MOBILE.name })
    expect(names()).toHaveLength(3)
    await userEvent.type(screen.getByRole('searchbox', { name: /Filter cards/ }), 'fib')
    expect(names()).toEqual([FIBRE.name])
    expect(screen.getByText('1 of 3 cards shown')).toHaveAttribute('role', 'status')
    const first = screen.getByRole('list', { name: 'Prospecting' })
    expect(first.parentElement).toHaveTextContent('1 card matches')
    expect(router.state.location.search).toContain('q=fib')
    expect(boardCalls).toBe(1)
  })

  it('FR-OPP-03 Needs attention shows only stale deals; Clear filter brings all back', async () => {
    const { router } = await renderApp('/opportunities/board')
    await screen.findByRole('link', { name: MOBILE.name })
    const stale = screen.getByRole('button', { name: 'Needs attention' })
    await userEvent.click(stale)
    expect(stale).toHaveAttribute('aria-pressed', 'true')
    expect(names()).toEqual([FIBRE.name])
    expect(router.state.location.search).toContain('stale=1')
    await userEvent.click(screen.getByRole('button', { name: 'Clear filter' }))
    await waitFor(() => {
      expect(names()).toHaveLength(3)
    })
    expect(screen.queryByRole('button', { name: 'Clear filter' })).not.toBeInTheDocument()
  })

  it('FR-OPP-03 the filter comes back from the URL', async () => {
    await renderApp('/opportunities/board?q=mobile')
    await screen.findByRole('link', { name: MOBILE.name })
    expect(names()).toEqual([MOBILE.name])
    expect(screen.getByRole('searchbox', { name: /Filter cards/ })).toHaveValue('mobile')
    const second = screen.getByRole('list', { name: 'Qualification' })
    expect(within(second).getAllByRole('listitem')).toHaveLength(1)
  })
})

describe('FR-OPP-03 cardMatches and filterBoard (loop 6)', () => {
  it('matches every word in the name, organization or owner, in any case', () => {
    expect(cardMatches(BRANCH, { text: 'BRANCH conn', staleOnly: false })).toBe(true)
    expect(cardMatches(BRANCH, { text: ORG.name.toLowerCase(), staleOnly: false })).toBe(true)
    expect(
      cardMatches(BRANCH, {
        text: OPPORTUNITY.owner.full_name.split(' ')[0] ?? '',
        staleOnly: false,
      }),
    ).toBe(true)
    expect(cardMatches(BRANCH, { text: 'branch mobile', staleOnly: false })).toBe(false)
    expect(cardMatches(BRANCH, { text: '', staleOnly: true })).toBe(false)
  })

  it('keeps the server totals and counts what is shown', () => {
    expect(filterBoard(BOARD, NO_FILTER)).toEqual({ board: BOARD, shown: 3, total: 3 })
    const result = filterBoard(BOARD, { text: 'mobile', staleOnly: false })
    expect(result.shown).toBe(1)
    expect(result.total).toBe(3)
    expect(result.board.columns[0]?.count).toBe(2)
    expect(result.board.columns[0]?.cards).toEqual([])
  })
})
