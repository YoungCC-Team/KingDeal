import { useState } from 'react'
import { Menu } from 'lucide-react'
import { NavLink, Outlet } from 'react-router-dom'
import { Brand } from '../common/Brand'
import { Button } from '../ui/controls'
import { Dialog } from '../ui/Dialog'

function PortalNavigation({ items, label, onNavigate }) {
  return (
    <nav className="portal-nav" aria-label={label}>
      {items.map(([path, text, Icon, exact]) => (
        <NavLink key={path} to={path} end={exact} onClick={onNavigate}>
          <Icon size={18} aria-hidden="true" />
          {text}
        </NavLink>
      ))}
    </nav>
  )
}

export function PortalLayout({
  home,
  title,
  menuLabel,
  user,
  accountLabel,
  items,
  search,
  actions,
  sidebarAction,
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  const closeMenu = () => setMenuOpen(false)

  return (
    <div className="portal-shell">
      <a className="skip-link" href="#main-content">
        Lewati ke konten
      </a>
      <aside className="portal-sidebar">
        <Brand to={home} />
        <p className="eyebrow">{title}</p>
        <PortalNavigation items={items} label={menuLabel} />
        <div className="sidebar-bottom">
          <span className="portal-avatar" aria-hidden="true">
            {user.name.slice(0, 1)}
          </span>
          <div className="portal-identity">
            <strong>{user.name}</strong>
            <small>{accountLabel}</small>
          </div>
          {sidebarAction}
        </div>
      </aside>
      <div className="portal-content">
        <header className="portal-header">
          <Button
            className="mobile-menu"
            variant="quiet"
            aria-label={'Buka ' + menuLabel.toLowerCase()}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(true)}
          >
            <Menu size={21} aria-hidden="true" />
          </Button>
          <span className="portal-title">{title}</span>
          {search}
          <div className="portal-header-actions">{actions}</div>
        </header>
        <main className="portal-main" id="main-content" tabIndex="-1">
          <Outlet />
        </main>
      </div>
      {menuOpen && (
        <Dialog title={menuLabel} onClose={closeMenu}>
          <PortalNavigation
            items={items}
            label={menuLabel}
            onNavigate={closeMenu}
          />
          {sidebarAction}
        </Dialog>
      )}
    </div>
  )
}
