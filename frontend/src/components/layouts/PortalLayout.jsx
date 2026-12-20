import { useState } from 'react'
import { Menu } from 'lucide-react'
import { NavLink, Outlet } from 'react-router-dom'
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
  sidebarBrand,
  title,
  menuLabel,
  user,
  accountLabel,
  accountSubtitle,
  items,
  search,
  headerActions,
  accountAction,
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  const closeMenu = () => setMenuOpen(false)
  const account = (
    <div className="portal-account">
      <div className="portal-profile">
        <span className="portal-avatar" aria-hidden="true">
          {user.profilePhoto ? (
            <img src={user.profilePhoto} alt="" />
          ) : (
            user.name.slice(0, 1)
          )}
        </span>
        <div className="portal-profile-label">
          <strong>{accountLabel}</strong>
          <small>{accountSubtitle}</small>
        </div>
      </div>
      {accountAction}
    </div>
  )

  return (
    <div className="portal-shell">
      <a className="skip-link" href="#main-content">
        Lewati ke konten
      </a>
      <aside className="portal-sidebar">
        {sidebarBrand}
        <PortalNavigation items={items} label={menuLabel} />
        {account}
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
          <div className="portal-header-actions">{headerActions}</div>
        </header>
        <main className="portal-main" id="main-content" tabIndex="-1">
          <Outlet />
        </main>
      </div>
      {menuOpen && (
        <Dialog title={menuLabel} onClose={closeMenu} className="portal-menu">
          <PortalNavigation
            items={items}
            label={menuLabel}
            onNavigate={closeMenu}
          />
          {account}
        </Dialog>
      )}
    </div>
  )
}
