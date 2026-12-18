import { Link } from 'react-router'
import { KeyRound, ShieldCheck } from 'lucide-react'
import { myAccess, type Account, type PersonalAccess } from '../../api/generated'
import { DataTable, StatusPill } from '../../components/admin'
import { Card, PageHeader } from '../../components/ui'
import { label, useData } from '../admin/data'

export function AccessSummary({ grants, firms, groups }: PersonalAccess) {
  return <div className="access-summary"><DataTable columns={['Company', 'Categories', 'Can edit company profile', 'Given by role']}>
    {grants.flatMap(({ block, role, roleId }) => (block.allCompanies ? ['all'] : block.companies).map(company =>
      <tr key={roleId + block.id + company}><td data-label="Company">{company === 'all' ? 'All companies' : label(firms, company)}</td>
        <td data-label="Categories">{block.allCategories ? 'All categories' : block.categories.map(id => label(groups, id)).join(', ')}</td>
        <td data-label="Edit profile">{block.editProfile ? 'Yes' : 'No'}</td><td data-label="Given by role">{role}</td></tr>))}
    {!grants.length && <tr><td colSpan={4}>No current company access.</td></tr>}
  </DataTable></div>
}
async function load() { return (await myAccess({ throwOnError: true })).data }
export function MyAccount({ account }: { account: Account }) {
  const { data, error } = useData(load, '')
  return <>
    <PageHeader title="My account"><Link className="btn link-button" to="/change-password"><KeyRound size={17}/>Change password</Link></PageHeader>
    <div className="grid grid-340">
      <Card><h2>Profile</h2>
        <div className="bar items-center"><strong>{account.name}</strong><StatusPill status="Active" /></div>
        <div className="sub mt-8">{account.email}</div>
      </Card>
      <Card><h2>Assigned roles</h2><div className="bar">
        {[...new Set(data?.grants.map(g => g.role))].map(name => <span className="chip" key={name}><ShieldCheck size={16}/>{name}</span>)}
      </div></Card>
    </div>
    <section><h2>My access</h2>{data ? <AccessSummary {...data} /> : error || 'Loading access…'}</section>
  </>
}
