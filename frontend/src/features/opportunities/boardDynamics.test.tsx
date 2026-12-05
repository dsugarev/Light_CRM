import { fireEvent, screen, waitFor, within } from '@testing-library/react'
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
import { clearNotifications } from '@/lib/notify'
import { renderApp } from '@/test/render'
import { problem, server } from '@/test/server'

import { moveCard } from './boardMoves'

// Loop 4, iteration 2: the board answers at once (optimistic move), with Undo.

type Schemas = components['schemas']

const OPEN = STAGES.filter((s) => s.stage_type === 'open')
function must<T>(value: T | undefined): T {
  if (value === undefined) throw new Error('fixture stage missing')
  return value
}
const QUALIFICATION = must(OPEN[1])
const PROPOSAL = must(OPEN[2])

const CARD: Schemas['BoardCard'] = {
  id: OPPORTUNITY.id,
  name: 'Branch connectivity',
  organization: { id: ORG.id, name: ORG.name },
  amount: '48000.00',
  expected_close_date: '2027-02-28',
  owner: OPPORTUNITY.owner,
  is_stale: false,
  can_edit: true,
  version: 2,
}

/** A board whose card sits in `stageId` (none when won); the server keeps this state. */
function boardWith(stageId: string | null): Schemas['Board'] {
  return {
    pipeline_id: PIPELINE.id,
    currency: 'EUR',
    truncated: false,
    columns: OPEN.map((s) => {
      const here = s.id === stageId
      return {
        stage: summary(s),
        count: here ? 1 : 0,
        total_amount: here ? '48000.00' : '0.00',
        weighted_amount: here ? '12000.00' : '0.00',
        cards: here ? [CARD] : [],
      }
    }),
  }
}

function serverBoard() {
  const state = { stageId: QUALIFICATION.id as string | null, version: 2 }
  server.use(
    http.get('*/api/v1/opportunities/board', () => HttpResponse.json(boardWith(state.stageId))),
  )
  return state
}

async function moveTo(target: string) {
  await userEvent.selectOptions(
    await screen.findByRole('combobox', { name: 'Move Branch connectivity to' }),
    target,
  )
}

beforeEach(() => {
  // Toasts live in a module store; start each case without the last one's.
  clearNotifications()
  referenceLists()
  signedInAs(REP_ME)
})

describe('FR-OPP-03 board responds at once (loop 4)', () => {
  it('FR-OPP-03 the card is in the new column before the server answers, and totals show as updating', async () => {
    const state = serverBoard()
    let release: () => void = () => undefined
    const held = new Promise<void>((resolve) => {
      release = resolve
    })
    server.use(
      http.post(`*/api/v1/opportunities/${OPPORTUNITY.id}/move`, async () => {
        await held
        state.stageId = PROPOSAL.id
        state.version = 3
        return HttpResponse.json({ ...OPPORTUNITY, stage: summary(PROPOSAL), version: 3 })
      }),
    )
    await renderApp('/opportunities/board')
    await moveTo(`stage:${PROPOSAL.id}`)
    const target = screen.getByRole('list', { name: 'Solution & Proposal' })
    expect(
      await within(target).findByRole('link', { name: 'Branch connectivity' }),
    ).toBeInTheDocument()
    expect(
      within(screen.getByRole('list', { name: 'Qualification' })).queryByRole('link'),
    ).not.toBeInTheDocument()
    expect(screen.getByTestId(`card-${CARD.id}`)).toHaveAttribute('data-moved', 'true')
    expect(screen.getByTestId(`totals-${PROPOSAL.id}`)).toHaveAttribute('aria-busy', 'true')
    // Until the answer is in, the card can't be moved again with its old version.
    expect(screen.getByTestId(`card-${CARD.id}`)).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByRole('combobox', { name: 'Move Branch connectivity to' })).toBeDisabled()
    release()
    await waitFor(() => {
      expect(screen.getByTestId(`totals-${PROPOSAL.id}`)).toHaveAttribute('aria-busy', 'false')
    })
    expect(screen.getByTestId(`totals-${PROPOSAL.id}`)).toHaveTextContent('1 opportunity')
    expect(screen.getByRole('combobox', { name: 'Move Branch connectivity to' })).toBeEnabled()
    await waitFor(
      () => {
        expect(screen.getByTestId(`card-${CARD.id}`)).not.toHaveAttribute('data-moved')
      },
      { timeout: 3000 },
    )
  })

  it('FR-OPP-03 a refused move puts the card back and says why', async () => {
    serverBoard()
    server.use(
      http.post(`*/api/v1/opportunities/${OPPORTUNITY.id}/move`, () =>
        problem(409, 'conflict.version_mismatch'),
      ),
    )
    await renderApp('/opportunities/board')
    await moveTo(`stage:${PROPOSAL.id}`)
    const back = screen.getByRole('list', { name: 'Qualification' })
    expect(
      await within(back).findByRole('link', { name: 'Branch connectivity' }),
    ).toBeInTheDocument()
    await waitFor(() => {
      expect(
        within(screen.getByRole('list', { name: 'Solution & Proposal' })).queryByRole('link'),
      ).not.toBeInTheDocument()
    })
    expect(
      await screen.findByText(
        'Someone else changed this record. The latest version is shown; please repeat your change.',
      ),
    ).toBeInTheDocument()
  })

  it('FR-OPP-03 Undo in the toast moves the card back with the new version', async () => {
    const state = serverBoard()
    const moves: Record<string, unknown>[] = []
    server.use(
      http.post(`*/api/v1/opportunities/${OPPORTUNITY.id}/move`, async ({ request }) => {
        const body = (await request.json()) as { stage_id: string; version: number }
        moves.push(body)
        state.stageId = body.stage_id
        state.version = body.version + 1
        const stage = OPEN.find((s) => s.id === body.stage_id) ?? QUALIFICATION
        return HttpResponse.json({ ...OPPORTUNITY, stage: summary(stage), version: state.version })
      }),
    )
    await renderApp('/opportunities/board')
    await moveTo(`stage:${PROPOSAL.id}`)
    expect(await screen.findByText('Moved to Solution & Proposal.')).toBeInTheDocument()
    // fireEvent: the toast's swipe handling needs pointer capture, which jsdom lacks.
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(await screen.findByText('Moved back to Qualification.')).toBeInTheDocument()
    expect(moves).toEqual([
      { stage_id: PROPOSAL.id, version: 2 },
      { stage_id: QUALIFICATION.id, version: 3 },
    ])
    expect(
      await within(screen.getByRole('list', { name: 'Qualification' })).findByRole('link', {
        name: 'Branch connectivity',
      }),
    ).toBeInTheDocument()
    // The first toast closes, and undoing offers no second Undo.
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument()
    })
  })

  it('FR-OPP-03 a won card leaves the board at once, without Undo (reopening is FR-OPP-05)', async () => {
    const state = serverBoard()
    server.use(
      http.post(`*/api/v1/opportunities/${OPPORTUNITY.id}/close`, () => {
        state.stageId = null
        const won = STAGES.find((s) => s.stage_type === 'won') ?? QUALIFICATION
        return HttpResponse.json({ ...OPPORTUNITY, stage: summary(won), version: 3 })
      }),
    )
    await renderApp('/opportunities/board')
    await moveTo('close:won')
    await waitFor(() => {
      expect(screen.queryByRole('link', { name: 'Branch connectivity' })).not.toBeInTheDocument()
    })
    expect(await screen.findByText('Opportunity won.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument()
  })
})

describe('FR-OPP-03 moveCard (loop 4)', () => {
  it('puts the card first in the target column and keeps the server totals', () => {
    const before = boardWith(QUALIFICATION.id)
    const after = moveCard(before, CARD.id, { kind: 'stage', stageId: PROPOSAL.id })
    const column = (id: string) => after.columns.find((c) => c.stage.id === id)
    expect(column(PROPOSAL.id)?.cards.map((c) => c.id)).toEqual([CARD.id])
    expect(column(QUALIFICATION.id)?.cards).toEqual([])
    expect(column(QUALIFICATION.id)?.total_amount).toBe('48000.00')
    expect(before.columns.find((c) => c.stage.id === QUALIFICATION.id)?.cards).toHaveLength(1)
  })

  it('removes a won card and ignores an unknown one', () => {
    const before = boardWith(QUALIFICATION.id)
    expect(moveCard(before, CARD.id, { kind: 'won' }).columns.flatMap((c) => c.cards)).toEqual([])
    expect(moveCard(before, 'missing', { kind: 'won' })).toBe(before)
  })
})
