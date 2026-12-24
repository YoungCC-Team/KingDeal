import { Button } from '../../components/ui/controls'

export function AdminTabs({ id, label, tabs, active, onChange }) {
  function move(event) {
    const index = tabs.findIndex(([key]) => key === active)
    const target = {
      Home: 0,
      End: tabs.length - 1,
      ArrowLeft: (index + tabs.length - 1) % tabs.length,
      ArrowRight: (index + 1) % tabs.length,
    }[event.key]
    if (target === undefined) return
    event.preventDefault()
    const key = tabs[target][0]
    if (key !== active) onChange(key)
    document.getElementById(id + '-tab-' + key)?.focus()
  }
  return (
    <div
      className="admin-row-actions"
      role="tablist"
      aria-label={label}
      onKeyDown={move}
    >
      {tabs.map(([key, title, count]) => (
        <Button
          key={key}
          id={id + '-tab-' + key}
          role="tab"
          variant={active === key ? 'gold' : 'secondary'}
          aria-label={count == null ? undefined : `${title}, ${count} pesanan`}
          aria-selected={active === key}
          aria-controls={id + '-panel-' + key}
          tabIndex={active === key ? 0 : -1}
          onClick={() => {
            if (key !== active) onChange(key)
          }}
        >
          {title}
          {count != null && (
            <span className="portal-notice-count" aria-hidden="true">
              {count}
            </span>
          )}
        </Button>
      ))}
    </div>
  )
}
