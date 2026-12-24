import { ChevronDown, Ellipsis, Info, SlidersHorizontal } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { Button } from '../../components/ui/controls'
import { useRupiahInput } from '../../components/ui/useRupiahInput'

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
  fields,
  children,
  count = 0,
  onReset,
  actions,
  submit,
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
      {fields && <div className="admin-filter-fields">{fields}</div>}
      <div className="admin-toolbar-row">
        {search && <div className="admin-toolbar-search">{search}</div>}
        {(children || actions) && (
          <div className="admin-toolbar-actions">
            {children && (
              <Button
                ref={trigger}
                variant="secondary"
                aria-expanded={open}
                aria-controls={id}
                onClick={() => setOpen((value) => !value)}
              >
                <SlidersHorizontal size={16} aria-hidden="true" /> Filter
                {count > 0 ? ' (' + count + ')' : ''}
              </Button>
            )}
            {actions}
          </div>
        )}
      </div>
      {children && (
        <div
          hidden={!open && !submit}
          className="admin-filter-panel"
          onKeyDown={(event) => {
            if (open && event.key === 'Escape') {
              event.stopPropagation()
              close()
            }
          }}
        >
          <div id={id} className="admin-filter-fields" hidden={!open}>
            {children}
          </div>
          <div className="admin-filter-actions">
            {open && onReset && (
              <Button variant="quiet" onClick={onReset}>
                Reset Filter
              </Button>
            )}
            {submit ??
              (open && (
                <Button variant="secondary" onClick={close}>
                  Selesai
                </Button>
              ))}
          </div>
        </div>
      )}
    </div>
  )
}

export function AdminActionMenu({
  id,
  label,
  text,
  variant = 'secondary',
  children,
}) {
  const details = useRef(null)
  const options = useRef(null)

  useEffect(() => {
    const menu = details.current
    const panel = options.current
    const tableScroll = menu.closest('.admin-table .table-scroll')
    if (!tableScroll || typeof panel.showPopover !== 'function') return

    const summary = menu.querySelector('summary')
    const gap = 6
    const edge = 8

    function positionPanel() {
      const anchor = summary.getBoundingClientRect()
      const scroll = tableScroll.getBoundingClientRect()
      if (
        anchor.right <= scroll.left ||
        anchor.left >= scroll.right ||
        anchor.bottom <= 0 ||
        anchor.top >= window.innerHeight
      ) {
        menu.open = false
        return
      }
      const below = window.innerHeight - anchor.bottom - gap - edge
      const above = anchor.top - gap - edge
      panel.style.removeProperty('max-block-size')
      const openAbove = panel.offsetHeight > below && above > below
      const available = openAbove ? above : below
      panel.style.maxBlockSize =
        'min(18rem, 45vh, ' + Math.max(0, available) + 'px)'
      const left = Math.min(
        anchor.right - panel.offsetWidth,
        window.innerWidth - panel.offsetWidth - edge,
      )
      panel.style.left = Math.max(edge, left) + 'px'
      panel.style.top =
        (openAbove
          ? anchor.top - gap - panel.offsetHeight
          : anchor.bottom + gap) + 'px'
    }

    function stopPositioning() {
      window.removeEventListener('scroll', positionPanel, true)
      window.removeEventListener('resize', positionPanel)
    }

    function syncPopover() {
      if (menu.open) {
        if (!panel.matches(':popover-open')) panel.showPopover()
        positionPanel()
        window.addEventListener('scroll', positionPanel, {
          capture: true,
          passive: true,
        })
        window.addEventListener('resize', positionPanel)
      } else {
        if (panel.matches(':popover-open')) panel.hidePopover()
        panel.style.removeProperty('max-block-size')
        stopPositioning()
      }
    }

    panel.setAttribute('popover', 'manual')
    menu.addEventListener('toggle', syncPopover)
    return () => {
      menu.removeEventListener('toggle', syncPopover)
      stopPositioning()
    }
  }, [])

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
        className={'button button--' + variant}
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
        ref={options}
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

export function AdminTableAction({ icon: Icon, label, ...props }) {
  return (
    <Button
      variant="quiet"
      className="admin-table-action"
      aria-label={label}
      title={label}
      {...props}
    >
      <Icon size={16} aria-hidden="true" />
    </Button>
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

export function AdminCurrencyInput({
  id,
  label,
  error,
  value,
  onValueChange,
  visuallyRequired,
  ...props
}) {
  const amountInput = useRupiahInput(value, onValueChange)

  return (
    <div className="field">
      <label
        htmlFor={id}
        className={visuallyRequired ? 'admin-required-label' : undefined}
      >
        {label}
      </label>
      <div className="admin-currency-input">
        <input
          placeholder="0"
          {...props}
          id={id}
          {...amountInput}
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
