import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'

import type { Schemas } from '@/api/client'
import { clearNotifications } from '@/lib/notify'
import { OPPORTUNITY, opportunityLists, REP_ME, signedInAs, STAGES, summary } from '@/test/fixtures'
import { renderApp } from '@/test/render'
import { problem, server } from '@/test/server'

// Loop 5: the sales path answers at once and offers Undo, as the board does (loop 4).

type Opportunity = Schemas['OpportunityOut']

function must<T>(value: T | undefined): T {
  if (value === undefined) throw new Error('fixture stage missing')
  return value
}
const QUALIFICATION = must(STAGES[1])
const NEGOTIATION = must(STAGES[3])
const WON = must(STAGES[4])

/** The server keeps the opportunity's state; moves change it and bump the version. */
function serverOpportunity() {
  const state: { current: Opportunity; moves: unknown[] } = { current: OPPORTUNITY, moves: [] }
  opportunityLists()
  server.use(
    http.get(`*/api/v1/opportunities/${OPPORTUNITY.id}`, () => HttpResponse.json(state.current)),
    http.get(`*/api/v1/opportunities/${OPPORTUNITY.id}/stage-history`, () => HttpResponse.json([])),
    http.post(`*/api/v1/opportunities/${OPPORTUNITY.id}/move`, async ({ request }) => {
      const body = (await request.json()) as { stage_id: string; version: number }
      state.moves.push(body)
      const stage = STAGES.find((s) => s.id === body.stage_id) ?? QUALIFICATION
      state.current = { ...state.current, stage: summary(stage), version: body.version + 1 }
      return HttpResponse.json(state.current)
    }),
  )
  return state
}

function currentStep() {
  const path = screen.getByRole('list', { name: 'Sales path' })
  return within(path)
    .getAllByRole('listitem')
    .find((item) => item.getAttribute('aria-current') === 'step')
}

beforeEach(() => {
  clearNotifications()
  signedInAs(REP_ME)
})

describe('FR-OPP-02 sales path answers at once, with Undo (loop 5)', () => {
  it('FR-OPP-02 the new stage is current before the server answers, and the path waits', async () => {
    const state = serverOpportunity()
    let release: () => void = () => undefined
    const held = new Promise<void>((resolve) => {
      release = resolve
    })
    server.use(
      http.post(`*/api/v1/opportunities/${OPPORTUNITY.id}/move`, async () => {
        await held
        state.current = { ...OPPORTUNITY, stage: summary(NEGOTIATION), version: 3 }
        return HttpResponse.json(state.current)
      }),
    )
    await renderApp(`/opportunities/${OPPORTUNITY.id}`)
    await userEvent.click(await screen.findByRole('button', { name: 'Move to Negotiation' }))
    expect(currentStep()).toHaveTextContent('Negotiation')
    // No second move with the old version while the first is on its way.
    const path = screen.getByRole('list', { name: 'Sales path' })
    for (const button of within(path).getAllByRole('button')) expect(button).toBeDisabled()
    release()
    expect(await screen.findByText('Moved to Negotiation.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Undo' })).toBeInTheDocument()
  })

  it('FR-OPP-02 Undo moves back to the stage before with the new version', async () => {
    const state = serverOpportunity()
    await renderApp(`/opportunities/${OPPORTUNITY.id}`)
    await userEvent.click(await screen.findByRole('button', { name: 'Move to Negotiation' }))
    expect(await screen.findByText('Moved to Negotiation.')).toBeInTheDocument()
    // fireEvent: the toast's swipe handling needs pointer capture, which jsdom lacks.
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(await screen.findByText('Moved back to Qualification.')).toBeInTheDocument()
    expect(state.moves).toEqual([
      { stage_id: NEGOTIATION.id, version: 2 },
      { stage_id: QUALIFICATION.id, version: 3 },
    ])
    await waitFor(() => {
      expect(currentStep()).toHaveTextContent('Qualification')
    })
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument()
    })
  })

  it('FR-OPP-02 the Stage list and Move button offer Undo too', async () => {
    serverOpportunity()
    await renderApp(`/opportunities/${OPPORTUNITY.id}`)
    await userEvent.selectOptions(
      await screen.findByRole('combobox', { name: 'Stage' }),
      NEGOTIATION.id,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Move' }))
    expect(await screen.findByText('Moved to Negotiation.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Undo' })).toBeInTheDocument()
  })

  it('FR-OPP-02 a refused move puts the path back and says why', async () => {
    serverOpportunity()
    server.use(
      http.post(`*/api/v1/opportunities/${OPPORTUNITY.id}/move`, () =>
        problem(409, 'opportunity.closed'),
      ),
    )
    await renderApp(`/opportunities/${OPPORTUNITY.id}`)
    await userEvent.click(await screen.findByRole('button', { name: 'Move to Negotiation' }))
    await waitFor(() => {
      expect(currentStep()).toHaveTextContent('Qualification')
    })
    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument()
  })

  it('FR-OPP-02 a version conflict shows the latest stage from the server', async () => {
    serverOpportunity()
    server.use(
      http.post(`*/api/v1/opportunities/${OPPORTUNITY.id}/move`, () =>
        problem(409, 'conflict.version_mismatch', {
          current: { ...OPPORTUNITY, stage: summary(must(STAGES[2])), version: 5 },
        }),
      ),
    )
    await renderApp(`/opportunities/${OPPORTUNITY.id}`)
    await userEvent.click(await screen.findByRole('button', { name: 'Move to Negotiation' }))
    await waitFor(() => {
      expect(currentStep()).toHaveTextContent('Solution & Proposal')
    })
    expect(
      await screen.findByText(
        'Someone else changed this opportunity. The latest version is shown; please repeat your change.',
      ),
    ).toBeInTheDocument()
  })

  it('FR-OPP-05 closing as won offers no Undo (reopening is a Manager action)', async () => {
    const state = serverOpportunity()
    server.use(
      http.post(`*/api/v1/opportunities/${OPPORTUNITY.id}/close`, () => {
        state.current = {
          ...OPPORTUNITY,
          stage: summary(WON),
          actual_close_date: '2026-12-05',
          version: 3,
        }
        return HttpResponse.json(state.current)
      }),
    )
    await renderApp(`/opportunities/${OPPORTUNITY.id}`)
    await userEvent.click(await screen.findByRole('button', { name: 'Close as won' }))
    const form = await screen.findByRole('form', { name: 'Close as won' })
    await userEvent.click(within(form).getByRole('button', { name: /won/i }))
    expect(await screen.findByText('Opportunity won.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument()
  })
})
