import { useQuery } from '@tanstack/react-query'
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { api, call } from '@/api/client'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'

import { HIT_PATHS } from './hitPaths'

/** Time typing must pause before the box asks the server (ms). */
export const TYPEAHEAD_DELAY = 250
const MIN_CHARS = 2

/** True when the key press happened where the user is typing text. */
function typingIn(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  return ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
}

/**
 * Header search (FR-PARTY-04, loop 4): results appear under the box as you type, like the
 * global search of leading CRMs. ARIA 1.2 combobox with a list box: arrow keys move through
 * the results, Enter opens the highlighted record or, with none highlighted, the search page;
 * Escape closes the list, a second Escape clears the box. "/" focuses the box from anywhere
 * on the page outside a text field. Uses the existing quick-search endpoint (API spec section 12).
 */
export function HeaderSearch() {
  const { t } = useTranslation('party')
  const { t: tc } = useTranslation()
  const navigate = useNavigate()
  const listId = useId()
  const input = useRef<HTMLInputElement>(null)
  const [q, setQ] = useState('')
  const [term, setTerm] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)

  useEffect(() => {
    const next = q.trim()
    const timer = setTimeout(() => {
      setTerm(next)
      setActive(-1)
    }, TYPEAHEAD_DELAY)
    return () => {
      clearTimeout(timer)
    }
  }, [q])

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      // "/" focuses the search, as in many web apps. Ctrl/Cmd+K is kept for the command
      // palette, which is still an owner decision (UI backlog C-04).
      const shortcut =
        event.key === '/' &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        !typingIn(event.target)
      if (!shortcut) return
      event.preventDefault()
      input.current?.focus()
      input.current?.select()
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
    }
  }, [])

  const results = useQuery({
    // Same key as the search page, so opening "See all results" reuses the answer.
    queryKey: ['search', term],
    queryFn: () => call(api.GET('/api/v1/search', { params: { query: { q: term } } })),
    enabled: term.length >= MIN_CHARS,
    staleTime: 30_000,
  })
  const hits = term.length >= MIN_CHARS ? (results.data?.items ?? []) : []
  // The last option always leads to the full search page.
  const optionCount = hits.length + 1
  const expanded = open && q.trim().length >= MIN_CHARS
  const searching = term !== q.trim() || results.isFetching

  const reset = () => {
    setQ('')
    setTerm('')
    setOpen(false)
    setActive(-1)
    input.current?.blur()
  }
  const goTo = (path: string) => {
    reset()
    void navigate(path)
  }
  const seeAll = () => {
    const value = q.trim()
    if (value) goTo(`/search?q=${encodeURIComponent(value)}`)
  }
  const choose = (index: number) => {
    const hit = hits[index]
    if (hit) goTo(`${HIT_PATHS[hit.type]}/${hit.id}`)
    else seeAll()
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault()
        setOpen(true)
        setActive((i) => (i + 1) % optionCount)
        break
      case 'ArrowUp':
        event.preventDefault()
        setOpen(true)
        setActive((i) => (i <= 0 ? optionCount - 1 : i - 1))
        break
      case 'Escape':
        if (expanded) {
          event.preventDefault()
          setOpen(false)
          setActive(-1)
        } else if (q) {
          event.preventDefault()
          setQ('')
          setTerm('')
        }
        break
      case 'Enter':
        event.preventDefault()
        if (expanded && active >= 0) choose(active)
        else seeAll()
        break
    }
  }

  const optionId = (index: number) => `${listId}-option-${String(index)}`
  const optionClass = (index: number) =>
    `flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left text-sm pointer-coarse:py-3 ${
      index === active ? 'bg-accent text-accent-foreground' : 'hover:bg-muted'
    }`

  return (
    <form
      role="search"
      className="relative"
      onSubmit={(event) => {
        event.preventDefault()
      }}
    >
      <Input
        ref={input}
        type="search"
        role="combobox"
        aria-expanded={expanded}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={expanded && active >= 0 ? optionId(active) : undefined}
        aria-keyshortcuts="/"
        autoComplete="off"
        className="w-48 lg:w-64"
        aria-label={t('search.label')}
        // UX-13: the full hint does not fit the header box in Bulgarian; it stays the
        // field's name and tooltip, and the placeholder is the short word.
        title={`${t('search.label')} (${t('search.shortcut')})`}
        placeholder={tc('nav.search')}
        value={q}
        onChange={(e) => {
          setQ(e.target.value)
          setOpen(true)
        }}
        onFocus={() => {
          setOpen(true)
        }}
        onBlur={() => {
          setOpen(false)
          setActive(-1)
        }}
        onKeyDown={onKeyDown}
      />
      <ul
        id={listId}
        role="listbox"
        aria-label={t('search.suggestions')}
        hidden={!expanded}
        data-testid="search-suggestions"
        className="absolute top-full right-0 z-50 mt-1 max-h-[70vh] w-[min(28rem,calc(100vw-2rem))] animate-in overflow-y-auto rounded-lg border bg-popover py-1 text-popover-foreground shadow-lg duration-150 slide-in-from-top-1"
      >
        {hits.map((hit, index) => (
          <li
            key={`${hit.type}-${hit.id}`}
            id={optionId(index)}
            role="option"
            aria-selected={index === active}
            className={optionClass(index)}
            // Keep focus in the box, so the click lands before the list closes on blur.
            onMouseDown={(event) => {
              event.preventDefault()
            }}
            onMouseEnter={() => {
              setActive(index)
            }}
            onClick={() => {
              choose(index)
            }}
          >
            <Badge variant="secondary" className="shrink-0">
              {t(`search.${hit.type}`)}
            </Badge>
            <span className="min-w-0 flex-1 truncate">
              <span className="font-medium">{hit.label}</span>
              {hit.detail ? <span className="ml-2 text-muted-foreground">{hit.detail}</span> : null}
            </span>
          </li>
        ))}
        {!searching && term.length >= MIN_CHARS && hits.length === 0 && !results.isError ? (
          <li role="presentation" className="px-3 py-2 text-sm text-muted-foreground">
            {t('search.none')}
          </li>
        ) : null}
        {searching && hits.length === 0 ? (
          <li role="presentation" className="px-3 py-2 text-sm text-muted-foreground">
            {t('search.searching')}
          </li>
        ) : null}
        <li
          id={optionId(hits.length)}
          role="option"
          aria-selected={active === hits.length}
          className={`${optionClass(hits.length)} border-t font-medium text-primary`}
          onMouseDown={(event) => {
            event.preventDefault()
          }}
          onMouseEnter={() => {
            setActive(hits.length)
          }}
          onClick={seeAll}
        >
          {t('search.seeAll', { q: q.trim() })}
        </li>
      </ul>
      <span role="status" className="sr-only">
        {expanded && !searching && term.length >= MIN_CHARS
          ? t('search.resultCount', { count: hits.length })
          : ''}
      </span>
    </form>
  )
}
