import { useEffect, useState } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import { appConfig, currentUser, logout, type Branding } from './api/generated'
import { AppShell } from './components/Shell'
import { useModal } from './components/Modal'
import { Button } from './components/ui'
import { CredentialsForm, NoAccess } from './features/account/Auth'
import { MyAccount } from './features/account/Account'
import { headers, useData } from './features/admin/data'
import { Users, Roles } from './features/admin/Lists'
import { UserDetail } from './features/admin/UserDetail'
import { RoleDetail } from './features/admin/RoleDetail'
import { MasterLists } from './features/master/MasterLists'
import { ReminderDetail } from './features/master/ReminderDetail'
import { Settings } from './features/settings/Settings'

async function bootstrap() {
  const [config, user] = await Promise.all([appConfig({ throwOnError: true }), currentUser()])
  if (!user.data && user.response?.status !== 401) throw user.error
  return { config: config.data, account: user.data }
}

export function App() {
  const modal = useModal()
  const [reload, refresh] = useState(0)
  const { data, error } = useData(bootstrap, String(reload))
  const [branding, setBranding] = useState<Branding>()
  const product = branding?.productName ?? data?.config.productName
  useEffect(() => { if (product) document.title = product }, [product])
  if (!data) return <main className="auth">{error ? <Button onClick={() => refresh(reload + 1)}>Try again</Button> : 'Loading…'}</main>
  const config = { ...data.config, ...branding }
  const account = data.account
  async function signOut() {
    if (!await modal.leave()) return
    try {
      const { response, error } = await logout({ headers: await headers() })
      if (response?.ok || response?.status === 401) {
        modal.clear()
        return window.location.replace('/sign-in')
      }
      throw error
    } catch (e) { await modal.problem(e, signOut) }
  }
  if (!account) return <Routes>
    <Route path="/sign-in" element={<CredentialsForm config={config} />} />
    <Route path="*" element={<Navigate to="/sign-in" replace />} />
  </Routes>
  if (account.mustChangePassword) return <CredentialsForm config={config} account={account} signOut={signOut} />
  if (!account.hasRoles) return <NoAccess config={config} signOut={signOut} />
  return <Routes>
    <Route path="/change-password" element={<CredentialsForm account={account} config={config} />} />
    <Route path="*" element={<AppShell brand={config} account={account} signOut={signOut}>
      <Routes>
        {account.menu.includes('Users and roles') && <>
          <Route path="/admin" element={<Navigate to="/admin/users" replace />} />
          <Route path="/admin/users" element={<Users account={account} />} />
          <Route path="/admin/users/:id" element={<UserDetail config={config} account={account} />} />
          <Route path="/admin/roles" element={<Roles />} />
          <Route path="/admin/roles/:id" element={<RoleDetail />} />
        </>}
        {account.menu.includes('Master lists') && <>
          <Route path="/master" element={<Navigate to="/master/obligation-types" replace />} />
          <Route path="/master/:list" element={<MasterLists />} />
          <Route path="/master/reminder-types/:id" element={<ReminderDetail />} />
        </>}
        {account.menu.includes('Master setup') && <Route path="/settings" element={<Settings update={setBranding} />} />}
        <Route path="/" element={<MyAccount account={account} />} />
        <Route path="/account" element={<MyAccount account={account} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>} />
  </Routes>
}
