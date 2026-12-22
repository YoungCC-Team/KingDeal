import {
  ChevronDown,
  Ellipsis,
  Info,
  Search,
  SlidersHorizontal,
} from 'lucide-react'
import { useId, useLayoutEffect, useRef, useState } from 'react'
import { Button } from '../../components/ui/controls'

export function AdminPeriodSelect({ label, children, ...props }) {
  return (
    <div className="field">
      <select {...props} aria-label={label}>
        {children}
      </select>
    </div>
  )
}

export function AdminToolbar({
  search,
  children,
  count = 0,
  onReset,
  actions,
  footer,
}) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const trigger = useRef(null)
  function close() {
    setOpen(false)
    trigger.current?.focus()
  }

  return (
    <div className="admin-toolbar">
      <div className="admin-toolbar-row">
        {search && (
          <div className="admin-toolbar-search">
            {search}
            <Search size={16} aria-hidden="true" />
          </div>
        )}
        <div className="admin-toolbar-actions">
          {children && (
            <Button
              id={id + '-trigger'}
              variant="secondary"
              aria-expanded={open}
              aria-controls={id}
              onClick={(event) => {
                trigger.current = event.currentTarget
                setOpen((value) => !value)
              }}
            >
              <SlidersHorizontal size={16} aria-hidden="true" /> Filter
              {count > 0 ? ' (' + count + ')' : ''}
            </Button>
          )}
          {actions}
        </div>
      </div>
      {children && (
        <div
          id={id}
          hidden={!open}
          className="admin-filter-panel"
          aria-labelledby={id + '-trigger'}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.stopPropagation()
              close()
            }
          }}
        >
          <div className="admin-data-filters">{children}</div>
          <div className="admin-row-actions admin-filter-actions">
            {onReset && (
              <Button variant="quiet" onClick={onReset}>
                Reset Filter
              </Button>
            )}
            {footer ?? (
              <Button variant="secondary" onClick={close}>
                Selesai
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export function AdminActionMenu({ id, label, text, children }) {
  const details = useRef(null)
  const close = () => {
    details.current.open = false
    details.current.querySelector('summary')?.focus()
  }
  return (
    <details
      ref={details}
      className="admin-action-menu"
      name="admin-actions"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget))
          event.currentTarget.open = false
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && details.current.open) {
          event.stopPropagation()
          close()
        }
      }}
    >
      <summary
        id={id}
        className="button button--secondary"
        aria-label={label}
        title={label}
      >
        {text ? (
          <>
            {text}
            <ChevronDown
              className="admin-menu-chevron"
              size={14}
              aria-hidden="true"
            />
          </>
        ) : (
          <Ellipsis size={17} aria-hidden="true" />
        )}
      </summary>
      <div
        className="admin-action-options"
        onClick={(event) => {
          const action = event.target.closest('a,button')
          if (action && !action.disabled) close()
        }}
      >
        {children}
      </div>
    </details>
  )
}

export function AdminInfo({ label, children }) {
  const id = useId()
  return (
    <details className="admin-inline-info">
      <summary aria-label={'Penjelasan ' + label} aria-describedby={id}>
        <Info size={16} aria-hidden="true" />
      </summary>
      <div id={id}>{children}</div>
    </details>
  )
}

const groupInteger = (value) => value.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
const normalizeAmount = (value) =>
  value.replace(/^Rp\s*/i, '').replace(/[.\s]/g, '')

export function AdminCurrencyInput({
  id,
  label,
  error,
  value,
  onValueChange,
  ...props
}) {
  const input = useRef(null)
  const caret = useRef(null)
  const [, commitCaret] = useState(0)
  const digits = String(value ?? '')
  const display = /^\d+$/.test(digits) ? groupInteger(digits) : digits

  useLayoutEffect(() => {
    const element = input.current
    const position = caret.current
    if (!element || position === null || document.activeElement !== element)
      return
    if (position === 0) element.setSelectionRange(0, 0)
    else {
      let seen = 0
      let index = 0
      while (index < element.value.length && seen < position) {
        if (element.value[index] !== '.') seen++
        index++
      }
      element.setSelectionRange(index, index)
    }
    caret.current = null
  })

  function update(event) {
    const field = event.target
    input.current = field
    let amount = normalizeAmount(field.value)
    let position = normalizeAmount(
      field.value.slice(0, field.selectionStart),
    ).length
    if (!/^\d*$/.test(amount)) return
    const inputType = event.nativeEvent?.inputType
    if (
      amount === digits &&
      /^deleteContent(Backward|Forward)$/.test(inputType ?? '')
    ) {
      const removed =
        inputType === 'deleteContentBackward' ? position - 1 : position
      if (removed >= 0 && removed < amount.length) {
        amount = amount.slice(0, removed) + amount.slice(removed + 1)
        position = removed
      }
    }
    caret.current = position
    onValueChange(amount)
    commitCaret((tick) => tick + 1)
  }

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="admin-currency-input">
        <input
          {...props}
          id={id}
          inputMode="numeric"
          value={display}
          onChange={update}
          aria-invalid={error ? true : undefined}
          aria-describedby={
            [error && id + '-error', props['aria-describedby']]
              .filter(Boolean)
              .join(' ') || undefined
          }
        />
        <span className="admin-currency-prefix" aria-hidden="true">
          Rp
        </span>
      </div>
      {error && (
        <p id={id + '-error'} className="field-error">
          {error}
        </p>
      )}
    </div>
  )
}
