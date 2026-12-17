import { useEffect, useRef, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Button, FieldMessage } from './ui'

export function DataTable({ columns, children }: { columns: string[]; children: ReactNode }) {
  return <div className="tw"><table><thead><tr>{columns.map(c => <th key={c}>{c}</th>)}</tr></thead>
    <tbody>{children}</tbody></table></div>
}

export function StatusPill({ status }: { status: string }) {
  return <span className={'pill ' + (status === 'Active' ? 'ok' : status === 'No role' ? 'warn' : 'sub')}>{status}</span>
}

export function Selection({ label, options, selected, change }: {
  label: string; options: { id: string; name: string; active?: boolean }[]
  selected: string[]; change: (ids: string[]) => void
}) {
  return <div className="bar">
    {selected.map(id => {
      const item = options.find(o => o.id === id)
      return <button type="button" className="btn chip" key={id} aria-label={'Remove ' + item?.name}
        onClick={() => change(selected.filter(x => x !== id))}>{item?.name}{item?.active === false && ' (inactive)'} ×</button>
    })}
    <select className="select-180" aria-label={label} value="" onChange={e => change([...selected, e.target.value])}>
      <option value="" disabled>{label}</option>
      {options.filter(o => o.active !== false && !selected.includes(o.id)).map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
    </select>
  </div>
}

export function AdminTabs({ users }: { users: boolean }) {
  return <div className="seg self-start"><Link className={users ? 'on' : ''} to="/admin/users">Users</Link>
    <Link className={users ? '' : 'on'} to="/admin/roles">Roles and access</Link></div>
}

export function Dialog({ title, children, cancel, confirm, busy, error, action }: {
  title: string; children: ReactNode; cancel: () => void; confirm: () => void; busy: boolean; error: string; action: string
}) {
  const ref = useRef<HTMLFormElement>(null)
  useEffect(() => {
    const previous = document.activeElement as HTMLElement
    ref.current?.querySelector<HTMLElement>('input,button')?.focus()
    return () => previous?.focus()
  }, [])
  return <div className="scrim"><form ref={ref} role="dialog" aria-modal="true" aria-label={title} className="dlg"
    onSubmit={e => { e.preventDefault(); confirm() }}
    onKeyDown={e => {
      if (e.key === 'Escape' && !busy) cancel()
      if (e.key !== 'Tab') return
      const nodes = e.currentTarget.querySelectorAll<HTMLElement>('input,button:not(:disabled)')
      const end = nodes.length - 1
      if (document.activeElement === nodes[e.shiftKey ? 0 : end]) {
        e.preventDefault()
        nodes[e.shiftKey ? end : 0]?.focus()
      }
    }}>
    <h2 className="m-0">{title}</h2>{children}<FieldMessage message={error} />
    <div className="actions-end"><Button disabled={busy} onClick={cancel}>Cancel</Button>
      <Button primary type="submit" disabled={busy}>{action}</Button></div>
  </form></div>
}

export function Pager({ page, total, change }: { page: number; total: number; change: (page: number) => void }) {
  if (total <= 25 && page === 1) return null
  return <div className="row"><Button disabled={page === 1} onClick={() => change(page - 1)}>Previous</Button>
    Page {page} of {Math.ceil(total / 25)}
    <Button disabled={page * 25 >= total} onClick={() => change(page + 1)}>Next</Button></div>
}
