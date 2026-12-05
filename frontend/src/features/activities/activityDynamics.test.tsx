import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'

import type { Schemas } from '@/api/client'
import { clearNotifications } from '@/lib/notify'
import { OPPORTUNITY, opportunityLists, page, REP_ME, signedInAs } from '@/test/fixtures'
import { renderApp } from '@/test/render'
import { problem, server } from '@/test/server'

import { duePresetValue } from './activityValues'

// Loop 4, iteration 3: faster work with activities: instant task ticks with Undo, quick
// due times, and the cursor in the subject when the form opens.

const TASK: Schemas['ActivityOut'] = {
  id: '01930000-0000-7000-8000-0000000007b2',
  type: 'task',
  subject: 'Send the offer',
  body: null,
  occurred_at: '2026-11-17T08:30:00Z',
  due_at: '2026-11-10T09:00:00Z',
  done_at: null,
  is_done: false,
  is_overdue: true,
  owner: { id: REP_ME.id, full_name: REP_ME.full_name },
  assignee: { id: REP_ME.id, full_name: REP_ME.full_name },
  links: {
    lead: null,
    opportunity: { id: OPPORTUNITY.id, name: OPPORTUNITY.name },
    organization: null,
    contact: null,
  },
  created_at: '2026-11-17T08:30:00Z',
  updated_at: '2026-11-17T08:30:00Z',
  created_by: { id: REP_ME.id, full_name: REP_ME.full_name },
  archived_at: null,
  version: 2,
}

const CHECKBOX = 'Done: Send the offer'

function onOpportunity() {
  server.use(
    http.get(`*/api/v1/opportunities/${OPPORTUNITY.id}`, () => HttpResponse.json(OPPORTUNITY)),
    http.get(`*/api/v1/opportunities/${OPPORTUNITY.id}/stage-history`, () => HttpResponse.json([])),
    http.get(`*/api/v1/opportunities/${OPPORTUNITY.id}/timeline`, () =>
      HttpResponse.json({ items: [], total: 0, page: 1, page_size: 20 }),
    ),
    http.get('*/api/v1/users/lookup', () =>
      HttpResponse.json(
        page([{ id: REP_ME.id, full_name: REP_ME.full_name, email: REP_ME.email }]),
      ),
    ),
  )
}

beforeEach(() => {
  clearNotifications()
  opportunityLists()
  signedInAs(REP_ME)
})

describe('FR-ACT-02 task ticks answer at once (loop 4)', () => {
  it('FR-ACT-02 the box is ticked before the server answers', async () => {
    let release: () => void = () => undefined
    const held = new Promise<void>((resolve) => {
      release = resolve
    })
    let done = false
    server.use(
      http.get('*/api/v1/me/tasks', () => HttpResponse.json(page([{ ...TASK, is_done: done }]))),
      http.post(`*/api/v1/activities/${TASK.id}/complete`, async () => {
        await held
        done = true
        return HttpResponse.json({ ...TASK, is_done: true, version: 3 })
      }),
    )
    await renderApp('/tasks')
    const box = await screen.findByRole('checkbox', { name: CHECKBOX })
    await userEvent.click(box)
    expect(box).toBeChecked()
    expect(box).toBeDisabled()
    release()
    expect(await screen.findByText('Task done.')).toBeInTheDocument()
    await waitFor(() => {
      expect(screen.getByRole('checkbox', { name: CHECKBOX })).toBeEnabled()
    })
    expect(screen.getByRole('checkbox', { name: CHECKBOX })).toBeChecked()
  })

  it('FR-ACT-02 a refused tick is undone and the error shown', async () => {
    server.use(
      http.get('*/api/v1/me/tasks', () => HttpResponse.json(page([TASK]))),
      http.post(`*/api/v1/activities/${TASK.id}/complete`, () =>
        problem(409, 'conflict.version_mismatch'),
      ),
    )
    await renderApp('/tasks')
    const box = await screen.findByRole('checkbox', { name: CHECKBOX })
    await userEvent.click(box)
    await waitFor(() => {
      expect(screen.getByRole('checkbox', { name: CHECKBOX })).not.toBeChecked()
    })
    expect(await screen.findByText(/Someone else changed/)).toBeInTheDocument()
  })

  it('FR-ACT-02 Undo reopens the completed task with the new version, even after it left the list', async () => {
    let done = false
    const calls: { path: string; body: unknown }[] = []
    server.use(
      // My tasks hides done tasks, so the row disappears after completing.
      http.get('*/api/v1/me/tasks', () => HttpResponse.json(page(done ? [] : [TASK]))),
      http.post(`*/api/v1/activities/${TASK.id}/complete`, async ({ request }) => {
        calls.push({ path: 'complete', body: await request.json() })
        done = true
        return HttpResponse.json({ ...TASK, is_done: true, version: 3 })
      }),
      http.post(`*/api/v1/activities/${TASK.id}/reopen`, async ({ request }) => {
        calls.push({ path: 'reopen', body: await request.json() })
        done = false
        return HttpResponse.json({ ...TASK, version: 4 })
      }),
    )
    await renderApp('/tasks')
    await userEvent.click(await screen.findByRole('checkbox', { name: CHECKBOX }))
    expect(await screen.findByText('Task done.')).toBeInTheDocument()
    await waitFor(() => {
      expect(screen.queryByRole('checkbox', { name: CHECKBOX })).not.toBeInTheDocument()
    })
    // fireEvent: the toast's swipe handling needs pointer capture, which jsdom lacks.
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(await screen.findByRole('checkbox', { name: CHECKBOX })).not.toBeChecked()
    expect(await screen.findByText('Task reopened.')).toBeInTheDocument()
    expect(calls).toEqual([
      { path: 'complete', body: { version: 2 } },
      { path: 'reopen', body: { version: 3 } },
    ])
  })

  it('FR-ACT-02 reopening a done task offers no Undo', async () => {
    const doneTask = { ...TASK, is_done: true, is_overdue: false }
    server.use(
      http.get('*/api/v1/me/tasks', () => HttpResponse.json(page([doneTask]))),
      http.post(`*/api/v1/activities/${TASK.id}/reopen`, () =>
        HttpResponse.json({ ...TASK, version: 3 }),
      ),
    )
    await renderApp('/tasks')
    await userEvent.click(await screen.findByRole('checkbox', { name: CHECKBOX }))
    expect(await screen.findByText('Task reopened.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument()
  })
})

describe('FR-ACT-01/02 quicker activity form (loop 4)', () => {
  it('FR-ACT-01 the cursor is in Subject when the form opens', async () => {
    onOpportunity()
    await renderApp(`/opportunities/${OPPORTUNITY.id}`)
    await userEvent.click(await screen.findByRole('button', { name: 'Log activity' }))
    const form = screen.getByRole('form', { name: 'Log activity' })
    expect(within(form).getByLabelText('Subject')).toHaveFocus()
  })

  it('FR-ACT-02 a quick due time fills Due and is sent with the task', async () => {
    onOpportunity()
    let body: Record<string, unknown> = {}
    server.use(
      http.post('*/api/v1/activities', async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>
        return HttpResponse.json(TASK, { status: 201 })
      }),
    )
    await renderApp(`/opportunities/${OPPORTUNITY.id}`)
    await userEvent.click(await screen.findByRole('button', { name: 'Log activity' }))
    const form = screen.getByRole('form', { name: 'Log activity' })
    await userEvent.selectOptions(within(form).getByLabelText('Type'), 'task')
    await userEvent.type(within(form).getByLabelText('Subject'), 'Send the offer')
    const presets = within(form).getByRole('group', { name: 'Quick due times' })
    expect(
      within(presets)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Today 17:00', 'Tomorrow 09:00', 'In a week'])
    const tomorrow = within(presets).getByRole('button', { name: 'Tomorrow 09:00' })
    await userEvent.click(tomorrow)
    expect(tomorrow).toHaveAttribute('aria-pressed', 'true')
    expect(within(form).getByLabelText(/^Due/)).toHaveValue(duePresetValue('tomorrow'))
    await userEvent.click(within(form).getByRole('button', { name: 'Create task' }))
    await waitFor(() => {
      expect(body).toMatchObject({
        type: 'task',
        subject: 'Send the offer',
        due_at: new Date(duePresetValue('tomorrow')).toISOString(),
      })
    })
  })
})

describe('duePresetValue (loop 4)', () => {
  const now = new Date(2026, 11, 31, 14, 25) // 31 Dec 2026, 14:25 browser time

  it('gives today 17:00, tomorrow 09:00 and in a week 09:00, across the year end', () => {
    expect(duePresetValue('today', now)).toBe('2026-12-31T17:00')
    expect(duePresetValue('tomorrow', now)).toBe('2027-01-01T09:00')
    expect(duePresetValue('nextWeek', now)).toBe('2027-01-07T09:00')
  })
})
