import { useUnsaved, useModal } from '../../components/Modal'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import * as api from '../../api/generated'
import { AdminTabs, DataTable, Dialog, Pager, StatusPill } from '../../components/admin'
import { Button, FieldMessage, FormField, PageHeader } from '../../components/ui'
import { date, headers, label, roles, useAction, useData } from './data'

async function loadUsers(key: string) {
  return (await api.listUsers({ query: JSON.parse(key), throwOnError: true })).data
}
async function loadRoles(key: string) {
  return (await api.listRoles({ query: JSON.parse(key), throwOnError: true })).data
}

export function ResetPassword({ user, discard }: { user: api.UserView; discard?: () => void }) {
  const modal = useModal()
  const action = useAction()
  async function reset() {
    if (!await modal.leave()) return
    discard?.()
    if (!await modal.confirm({ title: 'Reset password?', kind: 'warn', action: 'Reset password', danger: true,
      body: 'Send the default password to ' + user.name + ' (' + user.email + ')? This ends their sessions. The email will recommend changing the password.' })) return
    await api.resetPassword({ path: { id: user.id }, headers: await headers(user.version), throwOnError: true })
    action.saved('Password reset and email submitted')
  }
  return <Button disabled={action.busy} onClick={() => action.run(reset)}>Reset password</Button>
}

export function Users({ account }: { account: api.Account }) {
  const navigate = useNavigate()
  const [filters, set] = useState({ Search: '', role: '', status: '', Page: 1 })
  const options = useData(roles, '')
  const { data, error } = useData(loadUsers, JSON.stringify({ ...filters, role: filters.role || undefined }))
  return <>
    <AdminTabs users />
    <PageHeader title="Users" subtitle="People who use the system and the roles they have">
      <Button primary onClick={() => navigate('/admin/users/new')}>Add user</Button>
    </PageHeader>
    <div className="bar card">
      <input placeholder="Search name or email" aria-label="Search" value={filters.Search}
        onChange={e => set({ ...filters, Page: 1, Search: e.target.value })} />
      <select aria-label="Role" value={filters.role} onChange={e => set({ ...filters, Page: 1, role: e.target.value })}>
        <option value="">All roles</option>{options.data?.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
      </select>
      <select aria-label="Status" value={filters.status} onChange={e => set({ ...filters, Page: 1, status: e.target.value })}>
        <option value="">All statuses</option><option>Active</option><option>Disabled</option><option>No role</option>
      </select>
    </div>
    <FieldMessage message={error || options.error || ''} />
    {data && <><DataTable columns={['Name', 'Email', 'Roles', 'Status', '']}>
      {data.items.map(u => <tr key={u.id}><td>{u.name}</td><td>{u.email}</td>
        <td>{u.roles.length ? u.roles.map(id => <span key={id} className="chip">{label(options.data ?? [], id)}</span>) :
          <span className="sub">None yet</span>}</td>
        <td><StatusPill status={u.status!} /></td><td><div className="cluster"><Button onClick={() => navigate('/admin/users/' + u.id)}>Open</Button>
          {u.enabled && account.email !== u.email && <ResetPassword user={u} />}</div></td></tr>)}
      {!data.items.length && <tr><td colSpan={5}>No matching users.</td></tr>}
    </DataTable><Pager page={filters.Page} total={Number(data.total)} change={Page => set({ ...filters, Page })} /></>}
    <div className="hint">A user sees nothing until at least one role is assigned.</div>
  </>
}

export function Duplicate({ role, close }: { role: api.RoleView; close: () => void }) {
  const [name, set] = useState(role.name + ' copy')
  useUnsaved(name !== role.name + ' copy')
  const action = useAction()
  return <Dialog {...action} title="Duplicate role" action="Duplicate" cancel={close}
    confirm={() => action.run(async () => {
      const { data } = await api.duplicateRole({ path: { id: role.id }, headers: await headers(role.version), body: { name }, throwOnError: true })
      close()
      action.saved('Role duplicated', '/admin/roles/' + data.id)
    })}>
    <FormField label="Role name"><input required value={name} onChange={e => set(e.target.value)} /></FormField>
    <div className="hint">Access blocks will be copied without members.</div>
  </Dialog>
}

export function Roles() {
  const [copy, setCopy] = useState<api.RoleView>()
  const [filters, set] = useState({ Search: '', Page: 1 })
  const { data, error } = useData(loadRoles, JSON.stringify(filters))
  const navigate = useNavigate()
  return <>
    <AdminTabs users={false} />
    <PageHeader title="Roles and access" subtitle="A role decides which companies and categories its users can see and change">
      <Button primary onClick={() => navigate('/admin/roles/new')}>Add role</Button>
    </PageHeader>
    <div className="bar card"><input placeholder="Search roles" aria-label="Search roles" value={filters.Search}
      onChange={e => set({ Page: 1, Search: e.target.value })} /></div>
    <FieldMessage message={error ?? ''} />
    {data && <><DataTable columns={['Role', 'Description', 'Companies', 'Users', 'Last changed', '']}>
      {data.items.map(r => <tr key={r.id}><td>{r.name} {r.builtIn && <StatusPill status="Built in" />}</td>
        <td>{r.description}</td><td>{r.companyCount}</td><td>{r.users.length}</td><td>{date(r.updatedAt)}</td>
        <td><div className="cluster"><Button onClick={() => navigate('/admin/roles/' + r.id)}>Open</Button>
          {!r.builtIn && <Button onClick={() => setCopy(r)}>Duplicate</Button>}</div></td></tr>)}
      {!data.items.length && <tr><td colSpan={6}>No matching roles.</td></tr>}
    </DataTable><Pager page={filters.Page} total={Number(data.total)} change={Page => set({ ...filters, Page })} /></>}
    <div className="hint">The System administrator role cannot be edited or deleted. At least one active user must have it. Its actions are recorded.</div>
    {copy && <Duplicate role={copy} close={() => setCopy(undefined)} />}
  </>
}
