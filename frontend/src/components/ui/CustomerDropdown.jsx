import { Check, ChevronDown } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import '../../styles/customer-dropdown.css'

const listLimit = 260

export function CustomerDropdown({
  id,
  label,
  icon: Icon,
  options,
  value,
  onChange,
  onBlur,
  error,
  ref: fieldRef,
}) {
  const anchor = useRef(null)
  const list = useRef(null)
  const [menu, setMenu] = useState(null)
  const selected = options.findIndex(([option]) => option === value)
  const active = menu ? Math.min(menu.index, options.length - 1) : -1
  const open = Boolean(menu)
  const optionId = (index) => `${id}-option-${index}`

  useEffect(() => {
    if (!open) return
    function closeOutside(event) {
      if (!anchor.current?.contains(event.target)) setMenu(null)
    }
    document.addEventListener('pointerdown', closeOutside)
    return () => document.removeEventListener('pointerdown', closeOutside)
  }, [open])

  useEffect(() => {
    const option = list.current?.children[active]
    if (option && list.current.scrollHeight > list.current.clientHeight)
      option.scrollIntoView?.({ block: 'nearest' })
  }, [active])

  function openMenu(trigger, index = Math.max(0, selected)) {
    const { top, bottom } = trigger.getBoundingClientRect()
    const below = window.innerHeight - bottom - 12
    const above = top - 12
    const opensUp =
      below < Math.min(listLimit, options.length * 42 + 12) && above > below
    setMenu({
      index,
      opensUp,
      height: Math.max(44, Math.min(listLimit, opensUp ? above : below)),
    })
  }

  function choose(index) {
    if (options[index]) onChange(options[index][0])
    setMenu(null)
  }

  function handleKey(event) {
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp':
      case 'Home':
      case 'End': {
        event.preventDefault()
        const last = options.length - 1
        const next =
          event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? last
              : Math.max(
                  0,
                  Math.min(last, active + (event.key === 'ArrowDown' ? 1 : -1)),
                )
        if (open) setMenu({ ...menu, index: next })
        else
          openMenu(
            event.currentTarget,
            event.key === 'Home' || event.key === 'End'
              ? next
              : Math.max(0, selected),
          )
        break
      }
      case 'Enter':
      case ' ':
        if (open) {
          event.preventDefault()
          choose(active)
        }
        break
      case 'Escape':
        if (open) {
          event.preventDefault()
          event.stopPropagation()
          setMenu(null)
        }
        break
      default:
        break
    }
  }

  return (
    <div className="field customer-dropdown">
      <label id={id + '-label'} htmlFor={id}>
        {label}
      </label>
      <div className="customer-dropdown-anchor" ref={anchor}>
        <button
          id={id}
          ref={fieldRef}
          type="button"
          className="customer-dropdown-trigger"
          role="combobox"
          aria-labelledby={id + '-label'}
          aria-expanded={open}
          data-has-selection={selected >= 0 || undefined}
          aria-controls={open ? id + '-choices' : undefined}
          aria-activedescendant={active >= 0 ? optionId(active) : undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? id + '-error' : undefined}
          onClick={(event) =>
            open ? setMenu(null) : openMenu(event.currentTarget)
          }
          onKeyDown={handleKey}
          onBlur={() => {
            setMenu(null)
            onBlur?.()
          }}
        >
          <span className="customer-dropdown-icon">
            <Icon size={17} aria-hidden="true" />
          </span>
          <span className="customer-dropdown-value">
            {options[selected]?.[1] ??
              'Pilih ' + label.toLocaleLowerCase('id-ID')}
          </span>
          <ChevronDown
            className="customer-dropdown-chevron"
            size={17}
            aria-hidden="true"
          />
        </button>
        {menu && (
          <ul
            ref={list}
            id={id + '-choices'}
            role="listbox"
            aria-labelledby={id + '-label'}
            className="customer-dropdown-list"
            data-opens-up={menu.opensUp}
            style={{ maxHeight: menu.height }}
          >
            {options.map(([option, name], index) => (
              <li
                key={option}
                id={optionId(index)}
                role="option"
                aria-selected={index === selected}
                data-active={index === active}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(index)}
              >
                {name}
                {index === selected && <Check size={17} aria-hidden="true" />}
              </li>
            ))}
          </ul>
        )}
      </div>
      {error && (
        <p className="field-error" id={id + '-error'}>
          {error}
        </p>
      )}
    </div>
  )
}
