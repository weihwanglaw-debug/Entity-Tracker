import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation } from 'react-router'
import { Bell, Building2, ChartColumn, ChevronLeft, ChevronRight, ClipboardCheck, Files, Layers3, LayoutDashboard, LogOut, Menu, Settings, ShieldCheck, UserRound, Users, X, type LucideIcon } from 'lucide-react'
import type { Account, Branding } from '../api/generated'

const icons: Record<string, LucideIcon> = {
  Dashboard: LayoutDashboard, Companies: Building2, People: Users, Compliance: ClipboardCheck,
  Alerts: Bell, Documents: Files, Reports: ChartColumn, 'Master lists': Layers3, 'Master setup': Settings, 'Users and roles': ShieldCheck,
}
const paths: Record<string,string> = { 'Master lists': '/master', 'Users and roles': '/admin', 'Master setup': '/settings' }
export function BrandLogo({ brand }: { brand: Branding }) {
  return brand.hasLogo ? <img className="brand-logo" src={'/api/v1/branding/logo?v=' + brand.version} alt="" /> :
    <span className="brand-logo brand-placeholder"><Layers3 size={21} aria-hidden /></span>
}
export function Brand({ brand }: { brand: Branding }) {
  return <div className="brand" title={brand.productName}><BrandLogo brand={brand} /><span className="brand-text">{brand.productName}</span></div>
}

function screen() { return window.innerWidth < 768 ? 'phone' : window.innerWidth < 1200 ? 'tablet' : 'desktop' }
export function AppShell({ brand, account, signOut, children }: {
  brand: Branding; account: Account; signOut: () => void; children: ReactNode
}) {
  const [size, setSize] = useState(screen)
  const [compact, setCompact] = useState(() => localStorage.getItem('sidebar.' + screen()) ?? (screen() === 'tablet' ? 'yes' : 'no'))
  const [open, setOpen] = useState(false)
  const nav = useRef<HTMLElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  const location = useLocation()
  const mobile = size === 'phone'
  const mini = !mobile && compact === 'yes'
  useEffect(() => {
    const resize = () => {
      const next = screen()
      if (next !== size) {
        setSize(next)
        setOpen(false)
        setCompact(localStorage.getItem('sidebar.' + next) ?? (next === 'tablet' ? 'yes' : 'no'))
      }
    }
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [size])
  useEffect(() => { setOpen(false) }, [location])
  useLayoutEffect(() => {
    if (!open) return
    const trigger = toggle.current
    const focus = () => nav.current?.querySelector('button')?.focus()
    const frame = requestAnimationFrame(focus)
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.querySelector('[role=alertdialog]')) setOpen(false)
    }
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('keydown', escape)
      cancelAnimationFrame(frame)
      requestAnimationFrame(() => trigger?.focus())
    }
  }, [open])
  const collapse = () => {
    setCompact(mini ? 'no' : 'yes')
    localStorage.setItem('sidebar.' + size, mini ? 'no' : 'yes')
  }
  return <div className={'app workspace' + (mini ? ' compact' : '') + (open ? ' drawer-open' : '')}>
    {open && <button className="drawer-shade" aria-label="Dismiss navigation" tabIndex={-1} onClick={() => setOpen(false)} />}
    <nav className="side" ref={nav} aria-label="Main" id="main-menu" inert={mobile && !open}>
      <div className="logo"><Brand brand={brand} />
        {mobile && <button className="icon-button" aria-label="Close navigation" onClick={() => setOpen(false)}><X /></button>}</div>
      {account.menu.map(item => {
        const Icon = icons[item] ?? Files
        const content = <><Icon aria-hidden size={19}/><span className="menu-text">{item}</span></>
        return paths[item] ? <NavLink key={item} to={paths[item]} title={item} aria-label={item}
          className={({ isActive }) => 'nav' + (isActive ? ' on' : '')}>{content}</NavLink>
          : <a key={item} className="nav" aria-disabled="true" aria-label={item} title={item + ' · Unavailable'}>{content}</a>
      })}
      {!mobile && <button className="nav collapse" aria-label={mini ? 'Expand sidebar' : 'Collapse sidebar'}
        title={mini ? 'Expand sidebar' : 'Collapse sidebar'} onClick={collapse}>
        {mini ? <ChevronRight size={19}/> : <><ChevronLeft size={19}/>Collapse sidebar</>}</button>}
    </nav>
    <div className="body-column" inert={open}>
      <header className="site-header">
        {mobile && <button className="icon-button" ref={toggle} aria-controls="main-menu" aria-expanded={open} aria-label="Open navigation" onClick={() => setOpen(true)}><Menu /></button>}
        <Link to="/account" className="identity" title={account.email}>
          <UserRound size={18} aria-hidden /><span>{account.name}</span></Link>
        <button className="nav signout" onClick={signOut}><LogOut size={17} aria-hidden />Sign out</button>
      </header>
      <main className="main">{children}</main>
      <footer className="site-footer">© {new Date().getFullYear()} {brand.companyName || brand.productName}. All rights reserved.</footer>
    </div>
  </div>
}
