/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { ADMIN_ME, signedInAs } from '@/test/fixtures'
import { renderApp } from '@/test/render'

import { readTheme, resolveTheme } from './theme'

// C-02 dark mode (owner decision 2026-12-06): Light, Dark or the system's choice, from the
// account menu; remembered in this browser and applied before the first paint.

type Listener = (event: { matches: boolean }) => void

/** A stand-in for the operating system's colour scheme. */
function systemScheme(initiallyDark: boolean) {
  const listeners = new Set<Listener>()
  const media = {
    matches: initiallyDark,
    addEventListener: (_: string, listener: Listener) => listeners.add(listener),
    removeEventListener: (_: string, listener: Listener) => listeners.delete(listener),
  }
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => media),
  )
  return {
    set(dark: boolean) {
      media.matches = dark
      for (const listener of listeners) listener({ matches: dark })
    },
  }
}

const isDark = () => document.documentElement.classList.contains('dark')

async function choose(name: string) {
  await userEvent.click(await screen.findByRole('button', { name: 'Account menu: Ada Admin' }))
  await userEvent.click(await screen.findByRole('menuitemradio', { name }))
  // A radio choice keeps the menu open, as for the language.
  await userEvent.keyboard('{Escape}')
}

beforeEach(() => {
  document.documentElement.classList.remove('dark')
  signedInAs(ADMIN_ME)
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('C-02 theme choice in the account menu', () => {
  it('C-02 offers the three choices, with the system default checked', async () => {
    systemScheme(false)
    await renderApp('/')
    await userEvent.click(await screen.findByRole('button', { name: 'Account menu: Ada Admin' }))
    const system = await screen.findByRole('menuitemradio', { name: 'Same as system' })
    expect(system).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('menuitemradio', { name: 'Light' })).toBeInTheDocument()
    expect(screen.getByRole('menuitemradio', { name: 'Dark' })).toBeInTheDocument()
  })

  it('C-02 Dark applies at once and is remembered; Same as system forgets it', async () => {
    systemScheme(false)
    await renderApp('/')
    await choose('Dark')
    await waitFor(() => {
      expect(isDark()).toBe(true)
    })
    expect(localStorage.getItem('crm.theme')).toBe('dark')
    expect(readTheme()).toBe('dark')
    await choose('Same as system')
    await waitFor(() => {
      expect(isDark()).toBe(false)
    })
    expect(localStorage.getItem('crm.theme')).toBeNull()
  })

  it('C-02 with Same as system, the page follows the system as it changes', async () => {
    const system = systemScheme(true)
    await renderApp('/')
    await waitFor(() => {
      expect(isDark()).toBe(true)
    })
    system.set(false)
    await waitFor(() => {
      expect(isDark()).toBe(false)
    })
  })

  it('C-02 Light wins over a dark system', async () => {
    systemScheme(true)
    localStorage.setItem('crm.theme', 'light')
    await renderApp('/')
    await screen.findByRole('button', { name: 'Account menu: Ada Admin' })
    expect(isDark()).toBe(false)
  })

  it('C-02 an unknown stored value, or no matchMedia, means light by the system default', () => {
    localStorage.setItem('crm.theme', 'purple')
    expect(readTheme()).toBe('system')
    vi.stubGlobal('matchMedia', undefined)
    expect(resolveTheme('system')).toBe('light')
  })
})

describe('C-02 theme before the first paint (public/theme-init.js)', () => {
  const script = readFileSync(resolve(process.cwd(), 'public/theme-init.js'), 'utf8')
  // The same file the browser loads from index.html, run here as it is.
  // eslint-disable-next-line @typescript-eslint/no-implied-eval
  const run = new Function(script) as () => void

  it.each([
    ['dark', false, true],
    ['light', true, false],
    [null, true, true],
    [null, false, false],
  ])('C-02 stored %s with a dark system %s gives dark %s', (stored, systemDark, expected) => {
    systemScheme(systemDark)
    if (stored) localStorage.setItem('crm.theme', stored)
    run()
    expect(isDark()).toBe(expected)
  })

  it('C-02 index.html loads it in the head, before the app', () => {
    const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8')
    expect(html.indexOf('/theme-init.js')).toBeGreaterThan(-1)
    expect(html.indexOf('/theme-init.js')).toBeLessThan(html.indexOf('</head>'))
  })
})
