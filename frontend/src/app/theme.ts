import { useEffect, useState } from 'react'

/** C-02 dark mode: the user's choice; `system` follows the operating system. */
export type ThemeChoice = 'system' | 'light' | 'dark'
export const THEME_CHOICES: readonly ThemeChoice[] = ['system', 'light', 'dark']

// Same key as public/theme-init.js, which applies the theme before the first paint.
// A display preference only: nothing secret is stored.
const KEY = 'crm.theme'
const QUERY = '(prefers-color-scheme: dark)'

function isChoice(value: unknown): value is ThemeChoice {
  return THEME_CHOICES.includes(value as ThemeChoice)
}

export function readTheme(): ThemeChoice {
  try {
    const value = localStorage.getItem(KEY)
    return isChoice(value) ? value : 'system'
  } catch {
    return 'system'
  }
}

function systemDark(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(QUERY).matches
}

export function resolveTheme(choice: ThemeChoice): 'light' | 'dark' {
  if (choice === 'system') return systemDark() ? 'dark' : 'light'
  return choice
}

function apply(resolved: 'light' | 'dark') {
  document.documentElement.classList.toggle('dark', resolved === 'dark')
}

/**
 * The theme choice and the theme in effect. Changing the choice applies it at once and
 * remembers it in this browser; with `system`, the page follows the operating system live.
 */
export function useTheme(): {
  choice: ThemeChoice
  resolved: 'light' | 'dark'
  setChoice: (choice: ThemeChoice) => void
} {
  const [choice, setChoiceState] = useState<ThemeChoice>(readTheme)
  const [resolved, setResolved] = useState(() => resolveTheme(choice))

  useEffect(() => {
    const update = () => {
      const next = resolveTheme(choice)
      setResolved(next)
      apply(next)
    }
    update()
    if (choice !== 'system' || typeof window.matchMedia !== 'function') return
    const media = window.matchMedia(QUERY)
    media.addEventListener('change', update)
    return () => {
      media.removeEventListener('change', update)
    }
  }, [choice])

  const setChoice = (next: ThemeChoice) => {
    setChoiceState(next)
    try {
      if (next === 'system') localStorage.removeItem(KEY)
      else localStorage.setItem(KEY, next)
    } catch {
      // Storage blocked: the choice lasts until the page reloads.
    }
  }
  return { choice, resolved, setChoice }
}
