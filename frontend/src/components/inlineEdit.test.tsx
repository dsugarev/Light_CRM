import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'

import type { Schemas } from '@/api/client'
import { clearNotifications } from '@/lib/notify'
import {
  LEAD,
  leadLists,
  OPPORTUNITY,
  opportunityLists,
  page,
  REP_ME,
  signedInAs,
  STAGES,
  summary,
  VIEWER_ME,
} from '@/test/fixtures'
import { renderApp } from '@/test/render'
import { problem, server } from '@/test/server'

// Loop 6: inline editing of single fields on the opportunity and lead pages (owner
// decision 2026-12-06). Saves go through the same PATCH with the version as the edit page.

type Opportunity = Schemas['OpportunityOut']

function onOpportunity(current: Opportunity = OPPORTUNITY) {
  const calls: Record<string, unknown>[] = []
  opportunityLists()
  server.use(
    http.get(`*/api/v1/opportunities/${OPPORTUNITY.id}`, () => HttpResponse.json(current)),
    http.get(`*/api/v1/opportunities/${OPPORTUNITY.id}/stage-history`, () => HttpResponse.json([])),
    http.get(`*/api/v1/opportunities/${OPPORTUNITY.id}/timeline`, () =>
      HttpResponse.json(page([])),
    ),
    http.patch(`*/api/v1/opportunities/${OPPORTUNITY.id}`, async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>
      calls.push(body)
      current = { ...current, ...body, version: current.version + 1 }
      return HttpResponse.json(current)
    }),
  )
  return calls
}

const EDIT_AMOUNT = 'Edit Amount (EUR)'
const WON = STAGES[4]

beforeEach(() => {
  clearNotifications()
  signedInAs(REP_ME)
})

describe('FR-OPP-01 inline editing on the opportunity page (loop 6)', () => {
  it('FR-OPP-01 Enter saves the amount with the version, and focus returns to the pencil', async () => {
    const calls = onOpportunity()
    await renderApp(`/opportunities/${OPPORTUNITY.id}`)
    await userEvent.click(await screen.findByRole('button', { name: EDIT_AMOUNT }))
    const input = screen.getByRole('spinbutton', { name: 'Amount (EUR)' })
    expect(input).toHaveFocus()
    expect(input).toHaveValue(48000)
    await userEvent.clear(input)
    await userEvent.type(input, '52000{Enter}')
    expect(await screen.findByText('Opportunity saved.')).toBeInTheDocument()
    expect(calls).toEqual([{ amount: '52000', version: OPPORTUNITY.version }])
    await waitFor(() => {
      expect(screen.getByRole('button', { name: EDIT_AMOUNT })).toHaveFocus()
    })
    expect(screen.queryByRole('spinbutton', { name: 'Amount (EUR)' })).not.toBeInTheDocument()
    expect(screen.getByText('€52,000.00')).toBeInTheDocument()
  })

  it('FR-OPP-01 Escape and Cancel leave the value unchanged, without a request', async () => {
    const calls = onOpportunity()
    await renderApp(`/opportunities/${OPPORTUNITY.id}`)
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Next step' }))
    await userEvent.type(screen.getByRole('textbox', { name: 'Next step' }), ' today{Escape}')
    expect(screen.queryByRole('textbox', { name: 'Next step' })).not.toBeInTheDocument()
    expect(screen.getByText(OPPORTUNITY.next_step ?? '')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Edit Next step' }))
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(calls).toEqual([])
  })

  it('FR-OPP-01 an unchanged value closes without saving; an emptied one is sent as none', async () => {
    const calls = onOpportunity()
    await renderApp(`/opportunities/${OPPORTUNITY.id}`)
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Next step' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(calls).toEqual([])
    await userEvent.click(screen.getByRole('button', { name: 'Edit Next step' }))
    await userEvent.clear(screen.getByRole('textbox', { name: 'Next step' }))
    await userEvent.keyboard('{Enter}')
    await waitFor(() => {
      expect(calls).toEqual([{ next_step: null, version: OPPORTUNITY.version }])
    })
  })

  it('FR-OPP-01 a field error stays under the input, which keeps the typed value', async () => {
    onOpportunity()
    server.use(
      http.patch(`*/api/v1/opportunities/${OPPORTUNITY.id}`, () =>
        problem(422, 'validation.failed', {
          errors: [{ field: 'competitor', code: 'validation.string_too_long' }],
        }),
      ),
    )
    await renderApp(`/opportunities/${OPPORTUNITY.id}`)
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Competitor' }))
    const input = screen.getByRole('textbox', { name: 'Competitor' })
    await userEvent.type(input, 'Rival{Enter}')
    expect(await screen.findByRole('alert')).toHaveTextContent('Too long.')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAccessibleDescription('Too long.')
    expect(input).toHaveValue('Rival')
  })

  it('FR-OPP-01 a version conflict closes the input and shows the latest version', async () => {
    onOpportunity()
    server.use(
      http.patch(`*/api/v1/opportunities/${OPPORTUNITY.id}`, () =>
        problem(409, 'conflict.version_mismatch', {
          current: { ...OPPORTUNITY, competitor: 'Other Telecom', version: 7 },
        }),
      ),
    )
    await renderApp(`/opportunities/${OPPORTUNITY.id}`)
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Competitor' }))
    await userEvent.type(screen.getByRole('textbox', { name: 'Competitor' }), 'Rival{Enter}')
    expect(await screen.findByText(/Someone else changed this opportunity/)).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Competitor' })).not.toBeInTheDocument()
    expect(screen.getByText('Other Telecom')).toBeInTheDocument()
  })

  it('FR-OPP-01 double-clicking the value opens the input too', async () => {
    onOpportunity()
    await renderApp(`/opportunities/${OPPORTUNITY.id}`)
    await userEvent.dblClick(await screen.findByText(OPPORTUNITY.next_step ?? ''))
    expect(screen.getByRole('textbox', { name: 'Next step' })).toHaveFocus()
  })

  it('FR-OPP-01 a closed opportunity has no pencils, as it has no Edit button', async () => {
    onOpportunity({ ...OPPORTUNITY, stage: summary(WON), actual_close_date: '2026-12-01' })
    await renderApp(`/opportunities/${OPPORTUNITY.id}`)
    await screen.findByText(OPPORTUNITY.next_step ?? '')
    expect(screen.queryByRole('button', { name: /^Edit / })).not.toBeInTheDocument()
  })

  it('NFR-04 a viewer, or an archived opportunity, has no pencils', async () => {
    signedInAs(VIEWER_ME)
    onOpportunity()
    const { unmount } = await renderApp(`/opportunities/${OPPORTUNITY.id}`)
    await screen.findByText(OPPORTUNITY.next_step ?? '')
    expect(screen.queryByRole('button', { name: /^Edit / })).not.toBeInTheDocument()
    unmount()

    signedInAs(REP_ME)
    onOpportunity({ ...OPPORTUNITY, archived_at: '2026-12-01T10:00:00Z' })
    await renderApp(`/opportunities/${OPPORTUNITY.id}`)
    await screen.findByText(OPPORTUNITY.next_step ?? '')
    expect(screen.queryByRole('button', { name: /^Edit / })).not.toBeInTheDocument()
  })
})

describe('FR-LEAD-02 inline editing on the lead page (loop 6)', () => {
  function onLead(lead = LEAD) {
    const calls: Record<string, unknown>[] = []
    leadLists()
    server.use(
      http.get(`*/api/v1/leads/${lead.id}`, () => HttpResponse.json(lead)),
      http.patch(`*/api/v1/leads/${lead.id}`, async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>
        calls.push(body)
        return HttpResponse.json({ ...lead, ...body, version: lead.version + 1 })
      }),
    )
    return calls
  }

  it('FR-LEAD-02 the company is saved in place', async () => {
    const calls = onLead()
    await renderApp(`/leads/${LEAD.id}`)
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Company' }))
    const input = screen.getByRole('textbox', { name: 'Company' })
    await userEvent.clear(input)
    await userEvent.type(input, 'Бета АД{Enter}')
    expect(await screen.findByText('Lead saved.')).toBeInTheDocument()
    expect(calls).toEqual([{ company_name: 'Бета АД', version: LEAD.version }])
  })

  it('FR-LEAD-02 a converted lead is read-only', async () => {
    onLead({ ...LEAD, status: 'converted' })
    await renderApp(`/leads/${LEAD.id}`)
    await screen.findByText(LEAD.company_name)
    expect(screen.queryByRole('button', { name: /^Edit / })).not.toBeInTheDocument()
  })
})
