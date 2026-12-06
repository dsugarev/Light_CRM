import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { ApiError } from '@/api/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useErrorText } from '@/lib/errors'

export type InlineEditType = 'text' | 'number' | 'date' | 'email' | 'tel'

interface InlineEditProps {
  /** The field's name, for the edit button and the input ("Edit Amount"). */
  label: string
  /** The API field, to pick its error out of a 422 answer. */
  field: string
  /** What the page shows when not editing (a formatted amount, a link, …). */
  display: ReactNode
  /** The raw value the input starts with; empty for no value. */
  value: string
  type?: InlineEditType
  editable: boolean
  /** Saves the new value ('' means none); rejects with the API error when refused. */
  onSave: (value: string) => Promise<unknown>
  inputProps?: { min?: number; step?: string; maxLength?: number; inputMode?: 'decimal' }
}

/**
 * Loop 6: edit one field where it is shown, as in leading CRMs (owner decision 2026-12-06).
 * The pencil button (or a double-click on the value) opens an input with the current value;
 * Enter or Save saves it with the record's version, Escape or Cancel leaves it unchanged.
 * A field error from the server stays under the input; other failures are announced by the
 * caller's mutation (toast) and keep the input open; a version conflict closes the input,
 * because the page then shows the latest version. Read-only users see only the value.
 */
export function InlineEdit({
  label,
  field,
  display,
  value,
  type = 'text',
  editable,
  onSave,
  inputProps,
}: InlineEditProps) {
  const { t } = useTranslation()
  const errorText = useErrorText()
  const errorId = useId()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(value)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const returnFocus = useRef(false)

  useEffect(() => {
    if (editing) {
      input.current?.focus()
      input.current?.select()
    } else if (returnFocus.current) {
      returnFocus.current = false
      trigger.current?.focus()
    }
  }, [editing])

  if (!editable) return <>{display}</>

  const start = () => {
    setDraft(value)
    setError(null)
    setEditing(true)
  }
  const stop = () => {
    returnFocus.current = true
    setEditing(false)
    setError(null)
  }
  const save = async () => {
    const next = draft.trim()
    if (next === value) {
      stop()
      return
    }
    setSaving(true)
    try {
      await onSave(next)
      stop()
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === 'conflict.version_mismatch') {
        stop()
      } else if (caught instanceof ApiError && caught.errors.length > 0) {
        const own = caught.errors.find((e) => e.field === field) ?? caught.errors[0]
        setError(errorText(own?.code))
      }
      // Any other failure is announced by the record's mutation hook (toast); the input
      // stays open with the typed value, so it can be saved again.
    } finally {
      setSaving(false)
    }
  }
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      void save()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      stop()
    }
  }

  if (editing) {
    return (
      <span className="flex flex-col gap-1">
        <span className="flex items-center gap-2">
          <Input
            ref={input}
            type={type}
            aria-label={label}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            className="h-8 min-w-0 flex-1 sm:max-w-64"
            value={draft}
            disabled={saving}
            onChange={(event) => {
              setDraft(event.target.value)
            }}
            onKeyDown={onKeyDown}
            {...inputProps}
          />
          <Button
            type="button"
            size="sm"
            className="shrink-0"
            disabled={saving}
            onClick={() => {
              void save()
            }}
          >
            {saving ? t('actions.saving') : t('actions.save')}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="shrink-0"
            disabled={saving}
            onClick={stop}
          >
            {t('actions.cancel')}
          </Button>
        </span>
        {error ? (
          <span id={errorId} role="alert" className="text-xs text-destructive">
            {error}
          </span>
        ) : null}
      </span>
    )
  }

  return (
    <span className="group/inline inline-flex max-w-full items-center gap-1">
      <span className="min-w-0 break-words" onDoubleClick={start}>
        {display}
      </span>
      <button
        ref={trigger}
        type="button"
        aria-label={t('inlineEdit.edit', { field: label })}
        title={t('inlineEdit.edit', { field: label })}
        className="rounded px-1 text-muted-foreground opacity-0 transition-opacity group-hover/inline:opacity-100 hover:text-foreground focus-visible:opacity-100 pointer-coarse:opacity-100"
        onClick={start}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="size-3.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M12 20h9" />
          <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
        </svg>
      </button>
    </span>
  )
}
