import { useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import { changePassword, login, type Account, type Config } from '../../api/generated'
import { FormField } from '../../components/ui'
import { Brand } from '../../components/Shell'
import { useModal, useUnsaved } from '../../components/Modal'
import { headers, message } from '../admin/data'

function AuthLayout({ config, children, foot }: { config: Config; children: ReactNode; foot?: ReactNode }) {
  return <main className="auth"><div className="auth__brand"><Brand brand={config} /></div>
    <section className="card auth__card">{children}</section>{foot && <div className="auth__foot">{foot}</div>}</main>
}
export function NoAccess({ config, signOut }: { config: Config; signOut: () => void }) {
  return <AuthLayout config={config}>
    <div><h1>No access yet</h1><div className="sub">Your account has no role, so there is nothing to show. Ask an administrator to give you access.</div></div>
    <button className="btn w-full" onClick={signOut}>Sign out</button>
  </AuthLayout>
}

export function CredentialsForm({ config, account, signOut }: { config: Config; account?: Account; signOut?: () => void }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [dirty, setDirty] = useState(false)
  const modal = useModal()
  useUnsaved(!!account && dirty)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const password = String(form.get('password'))
    const newPassword = String(form.get('newPassword'))
    if (account && newPassword !== form.get('confirm')) return setError('New passwords do not match.')
    setBusy(true)
    setError('')
    try {
      const options = { headers: await headers(), throwOnError: true } as const
      if (account) await changePassword({ ...options, body: { currentPassword: password, newPassword } })
      else await login({ ...options, body: { email: String(form.get('email')), password } })
      modal.clear()
      window.location.replace(account ? '/sign-in?changed' : '/')
    } catch (e) {
      const status = (e as {status?: number}).status
      if (status === 401 && !account) setError('The email or password is not correct.')
      else if (status === 429) setError('Too many attempts. Try again later.')
      else if (status === 400) setError(message(e))
      else await modal.problem(e, () => setTimeout(() => { if (event.target instanceof HTMLFormElement) event.target.requestSubmit() }, 0))
    } finally { setBusy(false) }
  }
  return <AuthLayout config={config} foot={!account ? 'Forgot your password? Ask your administrator to reset it.' :
    account.mustChangePassword ? <button className="text-button" onClick={signOut}>Sign out</button> :
      <Link className="sub" to="/account" onClick={modal.clear}>Cancel</Link>}>
    <form className="stack-16" onSubmit={submit} onChange={e => setDirty([...new FormData(e.currentTarget).values()].some(Boolean))}>
      <div><h1>{account ? 'Choose a new password' : 'Sign in'}</h1>
        <div className="sub">{!account ? 'Use your work email and password.' : account.mustChangePassword ?
          'You must set a new password before you continue.' : account.email}</div></div>
      {!account && <FormField label="Email"><input type="email" name="email" autoComplete="username" maxLength={254} required /></FormField>}
      <FormField label={account ? (account.mustChangePassword ? 'Current (temporary) password' : 'Current password') : 'Password'}>
        <input name="password" type="password" autoComplete="current-password" required maxLength={Number(config.maximumLength)} />
      </FormField>
      {account && <>
        <FormField label="New password">
          <input type="password" name="newPassword" autoComplete="new-password" required minLength={Number(config.minimumLength)} maxLength={Number(config.maximumLength)} />
          <span className="hint">At least {config.minimumLength} characters.</span>
        </FormField>
        <FormField label="Confirm new password"><input type="password" name="confirm" autoComplete="new-password" required /></FormField>
      </>}
      {!account && new URLSearchParams(location.search).has('changed') &&
        <div className="msg ok" role="status">Password changed. Sign in again.</div>}
      {error && <div className="msg msg--err" role="alert">{error}</div>}
      <button className="btn p w-full" type="submit" disabled={busy}>{account ? 'Save password' : 'Sign in'}</button>
    </form>
  </AuthLayout>
}
