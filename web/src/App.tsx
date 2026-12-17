import { Users, Roles } from './features/admin/Lists'
import { UserDetail } from './features/admin/UserDetail'
import { RoleDetail } from './features/admin/RoleDetail'
import { useState, type FormEvent } from 'react'
import { Navigate, Route, Routes, Link } from 'react-router'
import { changePassword, getCsrf, login, logout, type Account, type Config } from './api/generated'
import { AppShell, Button, Card, FieldMessage, FormField, PageHeader } from './components/ui'

async function csrfHeaders() {
  const { data } = await getCsrf({ throwOnError: true })
  return { 'X-CSRF': data.token }
}

function CredentialsForm({ config, account }: { config: Config; account?: Account }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const title = account ? 'Change password' : 'Sign in'
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const password = String(form.get('password'))
    const newPassword = String(form.get('newPassword'))
    if (account && newPassword !== form.get('confirm')) return setError('New passwords do not match.')
    setBusy(true)
    setError('')
    try {
      const headers = await csrfHeaders()
      const result = account
        ? await changePassword({ headers, body: { currentPassword: password, newPassword } })
        : await login({ headers, body: { email: String(form.get('email')), password } })
      if (result.response?.ok) {
        window.location.replace(account ? '/sign-in?changed' : '/')
        return
      }
      if (account && result.response?.status === 401) return window.location.replace('/sign-in')
      const errors = result.error && 'errors' in result.error ? result.error.errors : undefined
      setError(result.response?.status === 429 ? 'Too many attempts. Try again later.' :
        (errors && Object.values(errors).flat()[0]) || (account ? 'Check your password and try again.' : 'Invalid email or password.'))
    } catch { setError('Unable to connect. Please try again.') }
    finally { setBusy(false) }
  }
  return <div className="stack-16 max-520">
    <PageHeader title={title} subtitle={account?.email} />
    <Card>
      <form className="stack-16" onSubmit={submit}>
        {!account && <FormField label="Email"><input type="email" name="email" autoComplete="username" maxLength={254} required /></FormField>}
        <FormField label={account ? 'Current password' : 'Password'}>
          <input name="password" type="password" autoComplete="current-password" required maxLength={Number(config.maximumLength)} />
        </FormField>
        {account && <>
          <FormField label="New password">
            <input type="password" name="newPassword" autoComplete="new-password" required minLength={Number(config.minimumLength)} maxLength={Number(config.maximumLength)} />
            <span className="hint">{config.minimumLength}–{config.maximumLength} characters</span>
          </FormField>
          <FormField label="Confirm new password"><input type="password" name="confirm" autoComplete="new-password" required /></FormField>
        </>}
        {!account && new URLSearchParams(location.search).has('changed') &&
          <div className="hint ok" role="status">Password changed. Sign in again.</div>}
        <FieldMessage message={error} />
        <div className="actions-end">
          {account && !account.mustChangePassword && <Link className="nav" to="/">Cancel</Link>}
          <Button type="submit" primary disabled={busy}>{title}</Button>
        </div>
      </form>
    </Card>
  </div>
}

export function App({ config, account }: { config: Config; account?: Account }) {
  const [error, setError] = useState('')
  async function signOut() {
    try {
      const { response } = await logout({ headers: await csrfHeaders() })
      if (response?.ok || response?.status === 401) return window.location.replace('/sign-in')
    } catch { /* Keep the current page until sign-out is confirmed. */ }
    setError('Unable to sign out. Please try again.')
  }
  return <AppShell product={config.productName} menu={account?.menu ?? []}>
    <Routes>
      {!account ? <>
        <Route path="/sign-in" element={<CredentialsForm config={config} />} />
        <Route path="*" element={<Navigate to="/sign-in" replace />} />
      </> : <>
        {account.menu.includes('Admin') && <>
          <Route path="/admin" element={<Navigate to="/admin/users" replace />} />
          <Route path="/admin/users" element={<Users />} />
          <Route path="/admin/users/:id" element={<UserDetail config={config} account={account} />} />
          <Route path="/admin/roles" element={<Roles />} />
          <Route path="/admin/roles/:id" element={<RoleDetail />} />
        </>}
        <Route path="/change-password" element={<>
          <CredentialsForm account={account} config={config} />
          {account.mustChangePassword && <div><Button onClick={signOut}>Sign out</Button></div>}
        </>} />
        <Route path="*" element={account.mustChangePassword ? <Navigate to="/change-password" replace /> : <>
          <PageHeader title="My account" subtitle={account.email}>
            <Link className="nav" to="/change-password">Change password</Link>
            <Button onClick={signOut}>Sign out</Button>
          </PageHeader>
          <div className="max-520"><Card>
            <h2>{account.name}</h2>
            <div className="sub">{account.menu.includes('Admin') ? <Link className="sub" to="/admin/users">Manage users and roles</Link> : 'Contact your administrator for access.'}</div>
          </Card></div>
        </>} />
      </>}
    </Routes>
    <FieldMessage message={error} />
  </AppShell>
}
