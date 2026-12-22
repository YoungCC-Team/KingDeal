import { useId, useState } from 'react'
import { Menu } from 'lucide-react'
import { NavLink, Outlet } from 'react-router-dom'
import { Button } from '../ui/controls'
import { Dialog } from '../ui/Dialog'

function PortalLinks({ items, onNavigate }) {
  return items.map(([path, text, Icon, exact]) => (
    <NavLink key={path} to={path} end={exact} onClick={onNavigate}>
      <Icon size={18} aria-hidden="true" />
      <span>{text}</span>
    </NavLink>
  ))
}

function PortalNavigation({ items, groups, label, onNavigate }) {
  return (
    <nav className="portal-nav" aria-label={label}>
      {groups ? (
        groups.map(([name, links]) => (
          <div className="portal-nav-group" key={name}>
            <span className="portal-nav-label">{name}</span>
            <PortalLinks items={links} onNavigate={onNavigate} />
          </div>
        ))
      ) : (
        <PortalLinks items={items} onNavigate={onNavigate} />
      )}
    </nav>
  )
}

export function PortalLayout({
  renderSidebarBrand,
  menuLabel,
  user,
  accountSubtitle,
  items,
  groups,
  className = '',
  search,
  headerActions,
  accountAction,
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const sidebarId = useId()
  const sidebarAction = `${sidebarCollapsed ? 'Tampilkan' : 'Sembunyikan'} ${menuLabel.toLowerCase()}`
  const closeMenu = () => setMenuOpen(false)
  const account = (
    <div className="portal-account">
      <div className="portal-profile">
        <span className="portal-avatar" aria-hidden="true">
          {user.profilePhoto ? (
            <img src={user.profilePhoto} alt="" />
          ) : (
            user.username.charAt(0).toUpperCase()
          )}
        </span>
        <div className="portal-profile-label">
          <strong>{user.username}</strong>
          <small>{accountSubtitle}</small>
        </div>
      </div>
      {accountAction}
    </div>
  )

  return (
    <div
      className={'portal-shell ' + className}
      data-sidebar-collapsed={sidebarCollapsed || undefined}
    >
      <a className="skip-link" href="#main-content">
        Lewati ke konten
      </a>
      <aside className="portal-sidebar" id={sidebarId}>
        {renderSidebarBrand?.()}
        <PortalNavigation items={items} groups={groups} label={menuLabel} />
        {account}
      </aside>
      <div className="portal-content">
        <header className="portal-header">
          <Button
            className="desktop-menu portal-menu-button"
            variant="quiet"
            aria-label={sidebarAction}
            aria-controls={sidebarId}
            aria-expanded={!sidebarCollapsed}
            onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
          >
            <Menu size={21} aria-hidden="true" />
          </Button>
          <Button
            className="mobile-menu portal-menu-button"
            variant="quiet"
            aria-label={'Buka ' + menuLabel.toLowerCase()}
            aria-haspopup="dialog"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(true)}
          >
            <Menu size={21} aria-hidden="true" />
          </Button>
          {search}
          <div className="portal-header-actions">{headerActions}</div>
        </header>
        <main className="portal-main" id="main-content" tabIndex="-1">
          <Outlet />
        </main>
      </div>
      {menuOpen && (
        <Dialog title={menuLabel} onClose={closeMenu} className="portal-menu">
          {renderSidebarBrand?.(closeMenu)}
          <PortalNavigation
            items={items}
            groups={groups}
            label={menuLabel}
            onNavigate={closeMenu}
          />
          {account}
        </Dialog>
      )}
    </div>
  )
}
