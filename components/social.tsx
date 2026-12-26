'use client'

import { useState, useEffect, useRef, useId, type RefObject, type ComponentProps } from 'react'
import { ArrowUpRight, CopyCheck } from 'lucide-react'
import type { IssueSummary, Person, Send } from '@/lib/model'

export function Similar({ send, game, title }: { send: Send; game: string; title: string }) {
  const key = game + '/' + title.trim()
  const [result, show] = useState<{ query: string; rows: IssueSummary[] }>()
  useEffect(() => {
    if (!game || title.trim().length < 3) return
    let active = true
    const timer = setTimeout(async () => {
      const data = await send({ action: 'similar', game, title: title.trim() })
      if (active) show({ query: key, rows: data.similar ?? [] })
    }, 380)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [key, game, title, send])
  if (result?.query !== key || !result.rows.length) return null
  return (
    <aside className="qt-similar" aria-labelledby="similar-heading">
      <h3 id="similar-heading" role="status">
        <CopyCheck />
        Possible duplicates
      </h3>
      <p>Open a match in a new tab to check it without losing your draft.</p>
      {result.rows.map((t) => (
        <a key={t.id} href={'#issue=' + t.id} target="_blank" rel="noopener noreferrer">
          <span>GB-{t.id}</span>
          <strong>{t.title}</strong>
          <small>{t.status}</small>
          <ArrowUpRight />
        </a>
      ))}
    </aside>
  )
}

export function MentionText({ text }: { text: string }) {
  return (
    <>
      {text.split(/((?<![A-Za-z0-9_.+@-])@[A-Za-z0-9_.-]{2,33}(?![A-Za-z0-9_.@-]))/g).map((word, i) =>
        i % 2 ? (
          <mark key={i} className="qt-mention">
            {word}
          </mark>
        ) : (
          word
        ),
      )}
    </>
  )
}

type BoxProps = Omit<ComponentProps<'textarea'>, 'ref' | 'value' | 'onChange'> & {
  input?: RefObject<HTMLTextAreaElement | null>
  people: Person[]
  self: string
  value: string
  write: (value: string) => void
}
export function MentionBox({ input, people, self, value, write, onKeyDown, ...rest }: BoxProps) {
  const own = useRef<HTMLTextAreaElement>(null)
  const field = input ?? own
  const list = useId()
  const [state, set] = useState<{ at: number; index: number }>()
  const update = (el: HTMLTextAreaElement) => {
    if (el.selectionStart !== el.selectionEnd) set(undefined)
    else set({ at: el.selectionStart, index: 0 })
  }
  const prefix =
    state && value.slice(0, state.at).match(/(?:^|[^A-Za-z0-9_.+@-])@([A-Za-z0-9_.-]{0,32})$/)?.[1]
  const matches =
    prefix === undefined
      ? []
      : [
          ...new Map(
            people
              .filter(
                (person) =>
                  person.id !== self && person.username.toLowerCase().startsWith(prefix.toLowerCase()),
              )
              .map((p) => [p.id, p]),
          ).values(),
        ].slice(0, 5)
  const index = state && state.index < matches.length ? state.index : 0
  useEffect(() => {
    if (matches.length) document.getElementById(list + index)?.scrollIntoView({ block: 'nearest' })
  }, [matches.length, index, list])
  function choose(person: Person) {
    if (!field.current || !state || prefix === undefined) return
    const beginning = value.slice(0, state.at - prefix.length) + person.username + ' '
    const next = beginning + value.slice(state.at)
    if (rest.maxLength && next.length > rest.maxLength) return
    write(next)
    set(undefined)
    requestAnimationFrame(() => {
      field.current?.focus()
      field.current?.setSelectionRange(beginning.length, beginning.length)
    })
  }
  return (
    <div className="qt-mention-box">
      {matches.length > 0 && (
        <div className="qt-options" id={list} role="listbox" aria-label="Mention a teammate">
          {matches.map((p, i) => (
            <button
              type="button"
              id={list + i}
              role="option"
              aria-selected={i === index}
              key={p.id}
              tabIndex={-1}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(p)}
            >
              <b>@{p.username}</b>
              <small>{p.role}</small>
            </button>
          ))}
        </div>
      )}
      <textarea
        {...rest}
        ref={field}
        value={value}
        aria-controls={matches.length ? list : undefined}
        aria-autocomplete="list"
        aria-activedescendant={matches.length ? list + index : undefined}
        onChange={(e) => {
          write(e.target.value)
          update(e.target)
        }}
        onClick={(e) => update(e.currentTarget)}
        onBlur={() => set(undefined)}
        onKeyDown={(e) => {
          if (
            matches.length &&
            state &&
            !e.nativeEvent.isComposing &&
            !e.ctrlKey &&
            !e.metaKey &&
            !e.shiftKey
          ) {
            if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
              e.preventDefault()
              set({
                ...state,
                index: (index + (e.key === 'ArrowUp' ? -1 : 1) + matches.length) % matches.length,
              })
              return
            }
            if (e.key === 'Enter' || e.key === 'Tab') {
              e.preventDefault()
              choose(matches[index])
              return
            }
            if (e.key === 'Escape') {
              e.preventDefault()
              e.stopPropagation()
              set(undefined)
              return
            }
            if (['Home', 'End', 'ArrowLeft', 'ArrowRight'].includes(e.key)) set(undefined)
          }
          onKeyDown?.(e)
        }}
      />
    </div>
  )
}
