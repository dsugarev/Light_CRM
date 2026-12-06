import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'

import type { Schemas } from '@/api/client'
import { ADMIN_ME, REP_ME, signedInAs } from '@/test/fixtures'
import { renderApp } from '@/test/render'
import { server } from '@/test/server'

// C-05: the Admin system status page (API spec section 2).

type SystemStatus = Schemas['SystemStatus']

const OK: SystemStatus = {
  version: '1.3.0',
  build: 'abc1234',
  checked_at: '2026-12-06T10:00:00Z',
  database: { status: 'ok' },
  worker: {
    status: 'ok',
    pending_events: 0,
    oldest_pending_at: null,
    last_dispatched_at: '2026-12-06T09:57:00Z',
  },
  webhooks: { failing_deliveries: 0, suspended_subscriptions: 0 },
}

function onStatus(...answers: SystemStatus[]) {
  let calls = 0
  server.use(
    // The shell counts webhook problems for the Integrations badge.
    http.get('*/api/v1/integration-clients', () => HttpResponse.json([])),
    http.get('*/api/v1/system/status', () => {
      const answer = answers[Math.min(calls, answers.length - 1)]
      calls += 1
      return HttpResponse.json(answer)
    }),
  )
  return () => calls
}

const card = (title: string) => {
  const heading = screen.getByText(title, { selector: '[data-slot="card-title"]' })
  const root = heading.closest('[data-slot="card"]')
  if (!(root instanceof HTMLElement)) throw new Error(`no card ${title}`)
  return within(root)
}

beforeEach(() => {
  signedInAs(ADMIN_ME)
})

describe('C-05 system status page', () => {
  it('C-05 a healthy system: version, database, worker and webhooks all fine', async () => {
    onStatus(OK)
    await renderApp('/admin/system')
    expect(await screen.findByText(/Everything is working\./)).toHaveTextContent(
      'Everything is working. Checked 6 Dec 2026, 12:00.',
    )
    expect(screen.getByRole('heading', { name: 'System status' })).toBeInTheDocument()
    expect(card('Database').getByText('Working')).toBeInTheDocument()
    const worker = card('Background worker')
    expect(worker.getByText('Working')).toBeInTheDocument()
    expect(worker.getByText('3 minutes ago')).toBeInTheDocument()
    expect(worker.queryByText('Oldest waiting since')).not.toBeInTheDocument()
    expect(card('Webhooks').getByText('No problems')).toBeInTheDocument()
    expect(card('Webhooks').getByRole('link', { name: 'Open the delivery log' })).toHaveAttribute(
      'href',
      '/admin/integrations/deliveries',
    )
    expect(card('Webhooks').queryByRole('link', { name: 'Open Integrations' })).toBeNull()
    expect(card('Version').getByText('1.3.0')).toBeInTheDocument()
    expect(card('Version').getByText('abc1234')).toBeInTheDocument()
  })

  it('C-05 a stopped worker, an unready database and webhook problems are flagged', async () => {
    onStatus({
      ...OK,
      database: { status: 'unavailable' },
      worker: {
        status: 'stalled',
        pending_events: 14,
        oldest_pending_at: '2026-12-06T09:35:00Z',
        last_dispatched_at: null,
      },
      webhooks: { failing_deliveries: 2, suspended_subscriptions: 1 },
    })
    await renderApp('/admin/system')
    expect(await screen.findByText(/Something needs attention\./)).toBeInTheDocument()
    expect(card('Database').getByText('Not available')).toBeInTheDocument()
    const worker = card('Background worker')
    expect(worker.getByText('Stopped')).toBeInTheDocument()
    expect(worker.getByText('14')).toBeInTheDocument()
    expect(worker.getByText('25 minutes ago')).toBeInTheDocument()
    expect(worker.getByText('Never')).toBeInTheDocument()
    expect(worker.getByText(/ask IT to check the worker service/)).toBeInTheDocument()
    const webhooks = card('Webhooks')
    expect(webhooks.getByText('3 problems')).toBeInTheDocument()
    // With failing deliveries the link opens the log filtered to them.
    expect(webhooks.getByRole('link', { name: 'Open the delivery log' })).toHaveAttribute(
      'href',
      '/admin/integrations/deliveries?status=failing',
    )
    expect(webhooks.getByRole('link', { name: 'Open Integrations' })).toHaveAttribute(
      'href',
      '/admin/integrations',
    )
  })

  it('C-05 Check now asks the server again', async () => {
    const calls = onStatus(OK, {
      ...OK,
      worker: { ...OK.worker, status: 'delayed', pending_events: 3 },
    })
    await renderApp('/admin/system')
    await screen.findByText(/Everything is working\./)
    await userEvent.click(screen.getByRole('button', { name: 'Check now' }))
    expect(await card('Background worker').findByText('Behind')).toBeInTheDocument()
    expect(calls()).toBe(2)
  })

  it('C-05 the page is in the Administration navigation for Admins only', async () => {
    onStatus(OK)
    await renderApp('/admin/system')
    const nav = await screen.findByRole('navigation', { name: 'Main navigation' })
    expect(within(nav).getByRole('link', { name: 'System status' })).toBeInTheDocument()
  })

  it('NFR-04 a Sales Rep neither sees the link nor opens the page', async () => {
    signedInAs(REP_ME)
    const calls = onStatus(OK)
    const { unmount } = await renderApp('/')
    const nav = await screen.findByRole('navigation', { name: 'Main navigation' })
    expect(within(nav).queryByRole('link', { name: 'System status' })).not.toBeInTheDocument()
    unmount()
    await renderApp('/admin/system')
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'System status' })).not.toBeInTheDocument()
    })
    expect(calls()).toBe(0)
  })
})
