import type { ButtonHTMLAttributes, ReactNode } from 'react'

export function Button({ primary, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { primary?: boolean }) {
  return <button type="button" {...props} className={primary ? 'btn p' : 'btn'} />
}

export function FormField({ label, children }: { label: string; children: ReactNode }) {
  return <label className="f">{label}{children}</label>
}

export function Card({ children }: { children: ReactNode }) {
  return <div className="card">{children}</div>
}

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return <div className="top">
    <div><h1>{title}</h1>{subtitle && <div className="sub">{subtitle}</div>}</div>
    {children && <div className="a">{children}</div>}
  </div>
}

export function FieldMessage({ message }: { message: string }) {
  return message && <div role="alert" className="hint err">{message}</div>
}

export function AppShell({ product, menu, children }: { product: string; menu: string[]; children: ReactNode }) {
  return <div className="app">
    <nav className="side" aria-label="Main">
      <div className="logo">{product}</div>
      {menu.map(item => <a className="nav" aria-disabled="true" title="Unavailable" key={item}>{item}</a>)}
    </nav>
    <main className="main">{children}</main>
  </div>
}
