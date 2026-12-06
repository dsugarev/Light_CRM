import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'

import { CONTACT, LEAD, ORG, REP_ME, referenceLists, signedInAs } from '@/test/fixtures'
import { renderApp } from '@/test/render'
import { server } from '@/test/server'

// Loop 4, iteration 1: type-ahead in the header search, like the global search of leading CRMs.

const LABEL = 'Search organizations, contacts, leads and opportunities'

function searchReturns(calls: string[] = []) {
  server.use(
    http.get('*/api/v1/search', ({ request }) => {
      const q = new URL(request.url).searchParams.get('q') ?? ''
      calls.push(q)
      if (q === 'zzz') return HttpResponse.json({ items: [] })
      return HttpResponse.json({
        items: [
          { type: 'organization', id: ORG.id, label: ORG.name, detail: 'София' },
          { type: 'contact', id: CONTACT.id, label: CONTACT.full_name, detail: ORG.name },
          { type: 'lead', id: LEAD.id, label: LEAD.title, detail: null },
        ],
      })
    }),
  )
  return calls
}

async function box() {
  return screen.findByRole('combobox', { name: LABEL })
}

beforeEach(() => {
  referenceLists()
  signedInAs(REP_ME)
})

describe('FR-PARTY-04 header search type-ahead (loop 4)', () => {
  it('FR-PARTY-04 shows results under the box once typing pauses, with one request', async () => {
    const calls = searchReturns()
    await renderApp('/')
    const input = await box()
    expect(input).toHaveAttribute('aria-expanded', 'false')
    await userEvent.type(input, 'acme')
    const list = await screen.findByRole('listbox', { name: 'Search suggestions' })
    expect(input).toHaveAttribute('aria-expanded', 'true')
    expect(await within(list).findByRole('option', { name: /^Organization/ })).toBeInTheDocument()
    const options = within(list).getAllByRole('option')
    expect(options.map((o) => o.textContent)).toEqual([
      `Organization${ORG.name}София`,
      `Contact${CONTACT.full_name}${ORG.name}`,
      `Lead${LEAD.title}`,
      'See all results for “acme”',
    ])
    expect(calls).toEqual(['acme'])
    expect(await screen.findByRole('status')).toHaveTextContent('3 results')
  })

  it('FR-PARTY-04 waits for two characters before asking the server', async () => {
    const calls = searchReturns()
    await renderApp('/')
    await userEvent.type(await box(), 'a')
    await new Promise((resolve) => setTimeout(resolve, 400))
    expect(calls).toEqual([])
    expect(screen.getByTestId('search-suggestions')).not.toBeVisible()
  })

  it('FR-PARTY-04 arrow keys highlight a result and Enter opens the record', async () => {
    searchReturns()
    const { router } = await renderApp('/')
    const input = await box()
    await userEvent.type(input, 'acme')
    await screen.findByRole('option', { name: /^Organization/ })
    await userEvent.keyboard('{ArrowDown}{ArrowDown}')
    const contact = screen.getByRole('option', { name: new RegExp(CONTACT.full_name) })
    expect(contact).toHaveAttribute('aria-selected', 'true')
    expect(input).toHaveAttribute('aria-activedescendant', contact.id)
    await userEvent.keyboard('{Enter}')
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/contacts/${CONTACT.id}`)
    })
    expect(input).toHaveValue('')
  })

  it('FR-PARTY-04 ArrowUp wraps to "See all results", and Enter without a highlight opens the search page', async () => {
    searchReturns()
    const { router } = await renderApp('/')
    const input = await box()
    await userEvent.type(input, 'acme')
    await screen.findByRole('option', { name: /^Organization/ })
    await userEvent.keyboard('{ArrowUp}')
    expect(screen.getByRole('option', { name: 'See all results for “acme”' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    await userEvent.keyboard('{Escape}{ArrowDown}{ArrowUp}{ArrowUp}{Escape}')
    await userEvent.keyboard('{Enter}')
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/search')
    })
    expect(router.state.location.search).toBe('?q=acme')
  })

  it('FR-PARTY-04 a click on a result opens it', async () => {
    searchReturns()
    const { router } = await renderApp('/')
    await userEvent.type(await box(), 'acme')
    await userEvent.click(await screen.findByRole('option', { name: new RegExp(LEAD.title) }))
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/leads/${LEAD.id}`)
    })
  })

  it('FR-PARTY-04 says when nothing matches and still offers the search page', async () => {
    searchReturns()
    await renderApp('/')
    await userEvent.type(await box(), 'zzz')
    expect(await screen.findByText('Nothing found.')).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'See all results for “zzz”' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('0 results')
  })

  it('FR-PARTY-04 Escape closes the list, a second Escape clears the box', async () => {
    searchReturns()
    await renderApp('/')
    const input = await box()
    await userEvent.type(input, 'acme')
    await screen.findByRole('option', { name: /^Organization/ })
    await userEvent.keyboard('{Escape}')
    expect(input).toHaveAttribute('aria-expanded', 'false')
    expect(input).toHaveValue('acme')
    await userEvent.keyboard('{Escape}')
    expect(input).toHaveValue('')
  })

  it('FR-PARTY-04 "/" focuses the box; "/" typed in a field stays there; Ctrl+K opens the palette, not the box', async () => {
    searchReturns()
    await renderApp('/')
    const input = await box()
    expect(input).toHaveAttribute('aria-keyshortcuts', '/')
    fireEvent.keyDown(document.body, { key: '/' })
    expect(input).toHaveFocus()
    input.blur()
    // Ctrl/Cmd+K belongs to the command palette (C-04, owner decision 2026-12-06).
    expect(fireEvent.keyDown(document.body, { key: 'k', ctrlKey: true })).toBe(false)
    expect(input).not.toHaveFocus()
    expect(
      await screen.findByRole('combobox', { name: 'Command or record name' }),
    ).toBeInTheDocument()
    fireEvent.keyDown(document.body, { key: 'k', ctrlKey: true })
    await waitFor(() => {
      expect(
        screen.queryByRole('combobox', { name: 'Command or record name' }),
      ).not.toBeInTheDocument()
    })
    // Typing "/" into another text field is just a character.
    const other = document.createElement('input')
    document.body.append(other)
    other.focus()
    expect(fireEvent.keyDown(other, { key: '/' })).toBe(true)
    expect(other).toHaveFocus()
    other.remove()
  })

  it('FR-PARTY-04 the list closes when the box loses focus', async () => {
    searchReturns()
    await renderApp('/')
    const input = await box()
    await userEvent.type(input, 'acme')
    await screen.findByRole('option', { name: /^Organization/ })
    await userEvent.tab()
    expect(input).toHaveAttribute('aria-expanded', 'false')
  })
})
