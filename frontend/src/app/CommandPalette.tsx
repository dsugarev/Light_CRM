import { Dialog } from '@base-ui/react/dialog'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { api, call } from '@/api/client'
import { Badge } from '@/components/ui/badge'
import { useRecentRecords } from '@/features/recent/useRecentRecords'
import { HIT_PATHS } from '@/features/search/hitPaths'
import { TYPEAHEAD_DELAY } from '@/features/search/HeaderSearch'
import { useCan } from '@/lib/permissions'

import { useNavGroups } from './navItems'
import { THEME_CHOICES, type ThemeChoice } from './theme'

const MIN_CHARS = 2

type GroupKey = 'navigate' | 'create' | 'recent' | 'records' | 'theme'

interface Command {
  id: string
  group: GroupKey
  label: string
  /** A small label before the text, such as the record type. */
  badge?: string
  run: () => void
}

/** True for Ctrl+K, or Cmd+K on a Mac. */
function isPaletteShortcut(event: globalThis.KeyboardEvent): boolean {
  return event.key.toLowerCase() === 'k' && (event.ctrlKey || event.metaKey) && !event.altKey
}

function matches(text: string, query: string): boolean {
  return text.toLocaleLowerCase().includes(query.toLocaleLowerCase())
}

/**
 * C-04 command palette (owner decision 2026-12-06): Ctrl+K or Cmd+K opens a box that goes to
 * any page the user may open, starts a new record, switches the theme, reopens a recently
 * viewed record, or finds a record by name, all from the keyboard. Pages and actions come
 * from the same permission checks as the navigation; records come from the quick-search
 * endpoint (API spec section 12) that the header search uses.
 */
export function CommandPalette({
  open,
  onOpenChange,
  theme,
  onThemeChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  theme: ThemeChoice
  onThemeChange: (choice: ThemeChoice) => void
}) {
  const { t } = useTranslation()
  const { t: tp } = useTranslation('party')
  const navigate = useNavigate()
  const can = useCan()
  const navGroups = useNavGroups()
  const recent = useRecentRecords()
  const listId = useId()
  const input = useRef<HTMLInputElement>(null)
  const isOpen = useRef(open)
  const [q, setQ] = useState('')
  const [term, setTerm] = useState('')
  const [active, setActive] = useState(0)

  useEffect(() => {
    isOpen.current = open
  }, [open])

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (!isPaletteShortcut(event)) return
      // Ctrl+K would otherwise put the cursor in the browser's address or search bar.
      event.preventDefault()
      onOpenChange(!isOpen.current)
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
    }
  }, [onOpenChange])

  useEffect(() => {
    const next = q.trim()
    const timer = setTimeout(() => {
      setTerm(next)
    }, TYPEAHEAD_DELAY)
    return () => {
      clearTimeout(timer)
    }
  }, [q])

  const results = useQuery({
    queryKey: ['search', term],
    queryFn: () => call(api.GET('/api/v1/search', { params: { query: { q: term } } })),
    enabled: open && term.length >= MIN_CHARS,
    staleTime: 30_000,
  })

  const close = () => {
    onOpenChange(false)
    setQ('')
    setTerm('')
    setActive(0)
  }
  const goTo = (path: string) => () => {
    void navigate(path)
  }

  const query = q.trim()
  const all: Command[] = [
    ...navGroups.flatMap((group) =>
      group.items.map((item) => ({
        id: `nav:${item.to}`,
        group: 'navigate' as const,
        label: item.label,
        run: goTo(item.to),
      })),
    ),
    ...(can('records.create')
      ? (['organization', 'contact', 'lead', 'opportunity'] as const).map((type) => ({
          id: `new:${type}`,
          group: 'create' as const,
          label: t(`palette.new.${type}`),
          run: goTo(`${HIT_PATHS[type]}/new`),
        }))
      : []),
    ...THEME_CHOICES.filter((choice) => choice !== theme).map((choice) => ({
      id: `theme:${choice}`,
      group: 'theme' as const,
      label: t('palette.themeTo', { theme: t(`theme.${choice}`) }),
      run: () => {
        onThemeChange(choice)
      },
    })),
    ...recent.map((record) => ({
      id: `recent:${record.type}:${record.id}`,
      group: 'recent' as const,
      label: record.label,
      badge: tp(`search.${record.type}`),
      run: goTo(`${HIT_PATHS[record.type]}/${record.id}`),
    })),
  ]
  const local = query ? all.filter((command) => matches(command.label, query)) : all
  const hits =
    term.length >= MIN_CHARS && query.length >= MIN_CHARS ? (results.data?.items ?? []) : []
  const records: Command[] = hits.map((hit) => ({
    id: `record:${hit.type}:${hit.id}`,
    group: 'records',
    label: hit.detail ? `${hit.label} · ${hit.detail}` : hit.label,
    badge: tp(`search.${hit.type}`),
    run: goTo(`${HIT_PATHS[hit.type]}/${hit.id}`),
  }))
  // Without a query, recent records first; with one, what matches by name, then records.
  const order: GroupKey[] = query
    ? ['navigate', 'create', 'recent', 'theme', 'records']
    : ['recent', 'navigate', 'create', 'theme']
  const groups = order
    .map((key) => ({
      key,
      commands: (key === 'records' ? records : local).filter((c) => c.group === key),
    }))
    .filter((group) => group.commands.length > 0)
  const commands = groups.flatMap((group) => group.commands)
  const current = Math.min(active, Math.max(commands.length - 1, 0))
  const searching = query.length >= MIN_CHARS && (term !== query || results.isFetching)

  const runCommand = (command: Command | undefined) => {
    if (!command) return
    close()
    command.run()
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (commands.length === 0) return
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault()
        setActive((current + 1) % commands.length)
        break
      case 'ArrowUp':
        event.preventDefault()
        setActive(current <= 0 ? commands.length - 1 : current - 1)
        break
      case 'Enter':
        event.preventDefault()
        runCommand(commands[current])
        break
    }
  }

  const optionId = (index: number) => `${listId}-option-${String(index)}`
  let index = -1

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (next) onOpenChange(true)
        else close()
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-overlay/30" />
        <Dialog.Popup
          initialFocus={input}
          className="fixed top-[12vh] left-1/2 z-50 flex max-h-[70vh] w-[min(36rem,calc(100vw-2rem))] -translate-x-1/2 animate-in flex-col overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-xl duration-150 outline-none fade-in-0 zoom-in-95"
        >
          <Dialog.Title className="sr-only">{t('palette.title')}</Dialog.Title>
          <input
            ref={input}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={commands.length > 0 ? optionId(current) : undefined}
            aria-label={t('palette.label')}
            placeholder={t('palette.placeholder')}
            autoComplete="off"
            className="w-full border-b bg-transparent px-4 py-3 text-base outline-none placeholder:text-muted-foreground"
            value={q}
            onChange={(event) => {
              setQ(event.target.value)
              setActive(0)
            }}
            onKeyDown={onKeyDown}
          />
          <div
            id={listId}
            role="listbox"
            aria-label={t('palette.results')}
            className="overflow-y-auto py-1"
          >
            {groups.map((group) => (
              <div
                key={group.key}
                role="group"
                aria-labelledby={`${listId}-${group.key}`}
                className="py-1"
              >
                <div
                  id={`${listId}-${group.key}`}
                  className="px-4 py-1 text-xs font-medium tracking-wide text-muted-foreground uppercase"
                >
                  {t(`palette.groups.${group.key}`)}
                </div>
                {group.commands.map((command) => {
                  index += 1
                  const position = index
                  return (
                    <div
                      key={command.id}
                      id={optionId(position)}
                      role="option"
                      aria-selected={position === current}
                      className={`mx-1 flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-sm pointer-coarse:py-3 ${
                        position === current ? 'bg-accent text-accent-foreground' : ''
                      }`}
                      onMouseDown={(event) => {
                        // Keep focus in the box.
                        event.preventDefault()
                      }}
                      onMouseMove={() => {
                        if (position !== current) setActive(position)
                      }}
                      onClick={() => {
                        runCommand(command)
                      }}
                    >
                      {command.badge ? (
                        <Badge variant="secondary" className="shrink-0">
                          {command.badge}
                        </Badge>
                      ) : null}
                      <span className="min-w-0 flex-1 truncate">{command.label}</span>
                    </div>
                  )
                })}
              </div>
            ))}
            {commands.length === 0 && !searching ? (
              <p className="px-4 py-3 text-sm text-muted-foreground">{t('palette.none')}</p>
            ) : null}
            {searching ? (
              <p className="px-4 py-2 text-sm text-muted-foreground">{tp('search.searching')}</p>
            ) : null}
          </div>
          <p className="border-t px-4 py-2 text-xs text-muted-foreground">{t('palette.help')}</p>
          <span role="status" className="sr-only">
            {searching ? '' : t('palette.count', { count: commands.length })}
          </span>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
