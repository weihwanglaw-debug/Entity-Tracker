import { useUnsaved, sameIds, useModal } from '../../components/Modal'
import { AccessSummary } from '../account/Account'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import * as api from '../../api/generated'
import { Button, Card, FieldMessage, FormField, PageHeader } from '../../components/ui'
import { Selection, StatusPill } from '../../components/admin'
import { categories, companies, headers, roles, useAction, useData } from './data'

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
  const modal = useModal()
  const action = useAction()
  const title = user?.name ?? 'Add user'
  const dirty = !sameIds(assigned, user?.roles ?? []) || name !== (user?.name ?? '') ||
    email !== (user?.email ?? '') || enabled !== (user?.enabled ?? true) || (!user && !!password)
  useUnsaved(dirty)
  function discardEdits() {
    setName(user?.name ?? '')
    setEmail(user?.email ?? '')
    setAssigned(user?.roles ?? [])
    setEnabled(user?.enabled ?? true)
  }
  async function changeStatus() {
    if (!user || !(await modal.leave())) return
    discardEdits()
    const verb = user.enabled ? 'Disable' : 'Reactivate'
    if (!await modal.confirm({ title: verb + ' ' + user.name + '?', action: verb + ' user', kind: 'warn',
      body: user.enabled ? 'They will lose access immediately. You can reactivate them later.' : 'They will regain access through their assigned roles.' })) return
    await api.updateUser({ path: { id: user.id }, headers: await headers(user.version), throwOnError: true,
      body: { name: user.name, email: user.email, roles: user.roles, enabled: !user.enabled } })
    action.saved(user.enabled ? 'User disabled' : 'User reactivated')
  }
  async function resetPassword() {
    if (!user || !await modal.leave()) return
    discardEdits()
    if (!await modal.confirm({ title: 'Reset password?', kind: 'warn', action: 'Reset password', danger: true,
      body: 'Send the default password to ' + user.name + ' (' + user.email + ')? This ends their sessions and requires a new password at next sign-in.' })) return
    await api.resetPassword({ path: { id: user.id }, headers: await headers(user.version), throwOnError: true })
    action.saved('Password reset and email submitted')
  }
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
    action.saved(user ? 'User updated' : 'User created', '/admin/users/' + result.data.id)
  }
  return <>
    <div className="sub"><Link className="sub" to="/admin/users">Users</Link> / {title}</div>
    <PageHeader title={<>{title} {user && <StatusPill status={user.status!} />}</>}>
      {user?.enabled && user.email !== account.email && <Button disabled={action.busy} onClick={() => action.run(resetPassword)}>Reset password</Button>}
      {user && <Button onClick={() => action.run(changeStatus)}>{user.enabled ? 'Disable' : 'Reactivate'} user</Button>}
      <Button primary disabled={action.busy} onClick={() => action.run(save)}>Save</Button>
    </PageHeader>

    <div className="grid grid-340">
      <Card><h2>Profile</h2><div className="stack-14">
        <FormField label="Name"><input required value={name} onChange={e => setName(e.target.value)} /></FormField>
        {action.field === 'name' && <FieldMessage message={action.error} />}
        <FormField label="Email"><input required type="email" value={email} onChange={e => setEmail(e.target.value)} /></FormField>
        {action.field === 'email' && <FieldMessage message={action.error} />}
        <FormField label="Status"><select value={enabled ? 'Active' : 'Disabled'} onChange={e => setEnabled(e.target.value === 'Active')}>
          <option>Active</option><option>Disabled</option></select></FormField>
        {!user && passwordField}
        {!['name','email'].includes(action.field) && <FieldMessage message={action.error} />}
      </div></Card>
      <Card><h2>Roles</h2><Selection label="Add a role" options={available} selected={assigned} change={setAssigned} />
        <div className="hint mt-12">Saving removes access from unassigned roles immediately.</div>
      </Card>
    </div>
    <div><h2>What this user can access</h2>
    <AccessSummary grants={grants} firms={firms} groups={groups} />
    <div className="hint mt-8">{dirty || enabled !== user?.enabled ? 'Save to update this access summary.' : 'Read only. Access combines all assigned roles.'}</div></div>
  </>
}
