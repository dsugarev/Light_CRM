import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'

import { rememberRecent } from '@/features/recent/recentRecords'
import { ADMIN_ME, LEAD, ORG, referenceLists, REP_ME, signedInAs, VIEWER_ME } from '@/test/fixtures'
import { renderApp } from '@/test/render'
import { server } from '@/test/server'

// C-04 command palette (owner decision 2026-12-06).

const BOX = 'Command or record name'

async function openPalette() {
  await screen.findByRole('button', { name: /Account menu/ })
  await userEvent.keyboard('{Control>}k{/Control}')
  const box = await screen.findByRole('combobox', { name: BOX })
  // The dialog moves focus into the box once it has opened.
  await waitFor(() => {
    expect(box).toHaveFocus()
  })
  return box
}

function options() {
  return within(screen.getByRole('listbox', { name: 'Commands and records' })).queryAllByRole(
    'option',
  )
}

function group(name: string) {
  return screen.queryByRole('group', { name })
}

beforeEach(() => {
  referenceLists()
  // Quick search finds nothing unless a case says otherwise.
  server.use(http.get('*/api/v1/search', () => HttpResponse.json({ items: [] })))
  document.documentElement.classList.remove('dark')
})

describe('C-04 command palette', () => {
  it('C-04 Ctrl+K opens it with the cursor in the box, and Escape closes it', async () => {
    signedInAs(REP_ME)
    await renderApp('/')
    const box = await openPalette()
    expect(box).toHaveFocus()
    expect(group('Go to')).toBeInTheDocument()
    expect(group('Create')).toBeInTheDocument()
    expect(options()[0]).toHaveAttribute('aria-selected', 'true')
    await userEvent.keyboard('{Escape}')
    await waitFor(() => {
      expect(screen.queryByRole('combobox', { name: BOX })).not.toBeInTheDocument()
    })
  })

  it('C-04 Cmd+K opens it too, even from a text field', async () => {
    signedInAs(REP_ME)
    await renderApp('/')
    await userEvent.click(await screen.findByRole('combobox', { name: /Search organizations/ }))
    await userEvent.keyboard('{Meta>}k{/Meta}')
    expect(await screen.findByRole('combobox', { name: BOX })).toHaveFocus()
  })

  it('C-04 typing filters by name, and Enter goes to the highlighted page', async () => {
    signedInAs(REP_ME)
    const { router } = await renderApp('/')
    await userEvent.type(await openPalette(), 'boa')
    expect(options().map((o) => o.textContent)).toEqual(['Board'])
    await userEvent.keyboard('{Enter}')
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/opportunities/board')
    })
    expect(screen.queryByRole('combobox', { name: BOX })).not.toBeInTheDocument()
  })

  it('C-04 arrow keys move through the commands and wrap around', async () => {
    signedInAs(REP_ME)
    await renderApp('/')
    const box = await openPalette()
    await userEvent.keyboard('{ArrowUp}')
    const last = options().at(-1)
    expect(last).toHaveAttribute('aria-selected', 'true')
    expect(box).toHaveAttribute('aria-activedescendant', last?.id)
    await userEvent.keyboard('{ArrowDown}')
    expect(options()[0]).toHaveAttribute('aria-selected', 'true')
  })

  it('C-04 offers only what the role may do: no admin pages for a rep, no Create for a viewer', async () => {
    signedInAs(REP_ME)
    const { unmount } = await renderApp('/')
    await userEvent.type(await openPalette(), 'users')
    expect(await screen.findByText('Nothing matches.')).toBeInTheDocument()
    unmount()

    signedInAs(VIEWER_ME)
    await renderApp('/')
    await openPalette()
    expect(group('Create')).not.toBeInTheDocument()
    expect(group('Go to')).toBeInTheDocument()
  })

  it('C-04 an Admin reaches the admin pages', async () => {
    signedInAs(ADMIN_ME)
    const { router } = await renderApp('/')
    await userEvent.type(await openPalette(), 'audit')
    await userEvent.keyboard('{Enter}')
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/admin/audit-log')
    })
  })

  it('C-04 New lead opens the new lead form', async () => {
    signedInAs(REP_ME)
    const { router } = await renderApp('/')
    await userEvent.type(await openPalette(), 'new lead')
    await userEvent.click(screen.getByRole('option', { name: 'New lead' }))
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/leads/new')
    })
  })

  it('C-04 finds records by name through quick search and opens one', async () => {
    signedInAs(REP_ME)
    const queries: string[] = []
    server.use(
      http.get('*/api/v1/search', ({ request }) => {
        queries.push(new URL(request.url).searchParams.get('q') ?? '')
        return HttpResponse.json({
          items: [{ type: 'organization', id: ORG.id, label: ORG.name, detail: 'София' }],
        })
      }),
    )
    const { router } = await renderApp('/')
    await userEvent.type(await openPalette(), ORG.name.slice(0, 4))
    const records = await screen.findByRole('group', { name: 'Records' })
    const hit = within(records).getByRole('option')
    expect(hit).toHaveTextContent(`Organization${ORG.name} · София`)
    expect(queries).toEqual([ORG.name.slice(0, 4)])
    await userEvent.click(hit)
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/organizations/${ORG.id}`)
    })
  })

  it('C-04 shows recently viewed records first', async () => {
    signedInAs(REP_ME)
    rememberRecent(REP_ME.id, { type: 'lead', id: LEAD.id, label: LEAD.title })
    await renderApp('/')
    await openPalette()
    const recent = screen.getByRole('group', { name: 'Recently viewed' })
    expect(within(recent).getByRole('option')).toHaveTextContent(`Lead${LEAD.title}`)
    expect(options()[0]).toHaveTextContent(LEAD.title)
  })

  it('C-04 switches the theme', async () => {
    signedInAs(REP_ME)
    await renderApp('/')
    await userEvent.type(await openPalette(), 'dark')
    await userEvent.keyboard('{Enter}')
    await waitFor(() => {
      expect(document.documentElement.classList.contains('dark')).toBe(true)
    })
    expect(localStorage.getItem('crm.theme')).toBe('dark')
  })

  it('C-04 the account menu opens it for mouse users, with the shortcut shown', async () => {
    signedInAs(REP_ME)
    await renderApp('/')
    await userEvent.click(await screen.findByRole('button', { name: 'Account menu: Boris Rep' }))
    const item = await screen.findByRole('menuitem', { name: /Commands…/ })
    expect(item).toHaveTextContent('Ctrl+K')
    await userEvent.click(item)
    expect(await screen.findByRole('combobox', { name: BOX })).toHaveFocus()
  })
})
