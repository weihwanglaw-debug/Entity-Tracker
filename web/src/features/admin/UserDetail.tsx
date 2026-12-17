import { useState } from 'react'
import { Link, useParams } from 'react-router'
import * as api from '../../api/generated'
import { Button, Card, FieldMessage, FormField, PageHeader } from '../../components/ui'
import { DataTable, Dialog, Selection, StatusPill } from '../../components/admin'
import { categories, companies, headers, label, roles, useAction, useData } from './data'

async function load(id: string) {
  const options = { path: { id }, throwOnError: true } as const
  const [user, access, available, firms, groups] = await Promise.all([
    id === 'new' ? undefined : api.getUser(options),
    id === 'new' ? undefined : api.getAccess(options),
    roles(), companies(), categories(),
  ])
  return { user: user?.data, grants: access?.data.grants ?? [], available, firms, groups }
}

type Props = { config: api.Config; account: api.Account }
export function UserDetail(props: Props) {
  const { id } = useParams()
  const { data, error } = useData(load, id!)
  return data ? <Editor key={id} {...props} {...data} /> : <div>{error || 'Loading user…'}</div>
}

function Editor({ user, grants, available, firms, groups, config, account }: Props & Awaited<ReturnType<typeof load>>) {
  const [name, setName] = useState(user?.name ?? '')
  const [email, setEmail] = useState(user?.email ?? '')
  const [enabled, setEnabled] = useState(user?.enabled ?? true)
  const [assigned, setAssigned] = useState(user?.roles ?? [])
  const [password, setPassword] = useState('')
  const [dialog, show] = useState<'disable' | 'reset'>()
  const action = useAction()
  const confirm = useAction()
  const title = user?.name ?? 'Add user'
  const dirty = assigned.join() !== user?.roles.join()
  const passwordField = <FormField label={user ? 'New password' : 'Initial password'}>
    <input type="password" required autoComplete="new-password" value={password} minLength={Number(config.minimumLength)}
      maxLength={Number(config.maximumLength)} onChange={e => setPassword(e.target.value)} />
    <span className="hint">{config.minimumLength}–{config.maximumLength} characters</span>
  </FormField>
  async function save() {
    const body = { name, email, enabled, roles: assigned }
    const options = { headers: await headers(user?.version), throwOnError: true } as const
    const result = user ? await api.updateUser({ ...options, path: { id: user.id }, body })
      : await api.createUser({ ...options, body: { ...body, password } })
    window.location.assign('/admin/users/' + result.data.id)
  }
  return <>
    <div className="sub"><Link className="sub" to="/admin/users">Users</Link> / {title}</div>
    <PageHeader title={<>{title} {user && <StatusPill status={user.status!} />}</>}>
      {user && user.email !== account.email && <Button onClick={() => show('reset')}>Reset password</Button>}
      {user && <Button onClick={() => show('disable')}>{user.enabled ? 'Disable' : 'Reactivate'} user</Button>}
      <Button primary disabled={action.busy} onClick={() => action.run(save)}>Save</Button>
    </PageHeader>
    <FieldMessage message={action.error} />
    <div className="grid grid-340">
      <Card><h2>Profile</h2><div className="stack-14">
        <FormField label="Name"><input required value={name} onChange={e => setName(e.target.value)} /></FormField>
        <FormField label="Email"><input required type="email" value={email} onChange={e => setEmail(e.target.value)} /></FormField>
        <FormField label="Status"><select value={enabled ? 'Active' : 'Disabled'} onChange={e => setEnabled(e.target.value === 'Active')}>
          <option>Active</option><option>Disabled</option></select></FormField>
        {!user && passwordField}
      </div></Card>
      <Card><h2>Roles</h2><Selection label="Add a role" options={available} selected={assigned} change={setAssigned} />
        <div className="hint mt-12">Saving removes access from unassigned roles immediately.</div>
      </Card>
    </div>
    <div><h2>What this user can access</h2>
    <DataTable columns={['Company', 'Categories', 'Can edit company profile', 'Given by role']}>
      {grants.flatMap(({ block, role, roleId }) => (block.allCompanies ? ['all'] : block.companies).map(company =>
        <tr key={roleId + block.id + company}><td>{company === 'all' ? 'All companies' : label(firms, company)}</td>
          <td>{block.allCategories ? 'All categories' : block.categories.map(id => label(groups, id)).join(', ')}</td>
          <td>{block.editProfile ? 'Yes' : 'No'}</td><td>{role}</td></tr>))}
      {!grants.length && <tr><td colSpan={4}>No current company access.</td></tr>}
    </DataTable>
    <div className="hint mt-8">{dirty || enabled !== user?.enabled ? 'Save to update this access summary.' : 'Read only. Access combines all assigned roles.'}</div></div>
    {dialog && user && <Dialog {...confirm} title={dialog === 'reset' ? 'Reset password' : user.enabled ? 'Disable user' : 'Reactivate user'}
      action={dialog === 'reset' ? 'Reset password' : user.enabled ? 'Disable' : 'Reactivate'}
      cancel={() => { setPassword(''); show(undefined) }} confirm={() => confirm.run(async () => {
        const options = { path: { id: user.id }, headers: await headers(user.version), throwOnError: true } as const
        if (dialog === 'reset') await api.resetPassword({ ...options, body: { password } })
        else await api.updateUser({ ...options, body: { name: user.name, email: user.email, roles: user.roles, enabled: !user.enabled } })
        window.location.reload()
      })}>
      {dialog === 'reset' ? passwordField : <div>Change the sign-in status for {user.name}? Unsaved edits will be discarded.</div>}
    </Dialog>}
  </>
}
