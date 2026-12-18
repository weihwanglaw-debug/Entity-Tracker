import { sameIds, useModal, useUnsaved } from '../../components/Modal'
import { useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import * as api from '../../api/generated'
import { Button, FieldMessage, FormField, PageHeader } from '../../components/ui'
import { DataTable, Selection, StatusPill } from '../../components/admin'
import { all, categories, companies, date, headers, label, users, useAction, useData } from './data'
import { Duplicate } from './Lists'

const empty = (): api.AccessBlock => ({ id: null, allCompanies: false, companies: [], allCategories: false, categories: [], editProfile: false })

async function load(id: string) {
  const path = { id }
  const [record, firms, groups, people, members, history] = await Promise.all([
    id === 'new' ? undefined : api.getRole({ path, throwOnError: true }),
    companies(), categories(), users(),
    id === 'new' ? [] : all(query => api.getMembers({ path, query, throwOnError: true })),
    id === 'new' ? [] : all(query => api.getHistory({ path, query, throwOnError: true })),
  ])
  return { role: record?.data, firms, groups, people, members, history }
}

type Details = Awaited<ReturnType<typeof load>>
export function RoleDetail() {
  const { id } = useParams()
  const { hash } = useLocation()
  const { data, error } = useData(load, id!)
  return data ? <Editor key={id + hash} {...data} /> : <div>{error || 'Loading role…'}</div>
}

function AccessBlockEditor({ index, block, update, remove, firms, groups }: Pick<Details, 'firms' | 'groups'> & {
  index: number; block: api.AccessBlock; update: (patch: Partial<api.AccessBlock>) => void; remove: () => void
}) {
  return <section className="sec" aria-label={'Access block ' + index}>
    <div className="row"><strong>Access block {index}</strong><Button onClick={remove}>Remove block</Button></div>
    <div className="fg">
      <div><div className="sub mb-6">Companies</div>
        <label className="check-row"><input type="checkbox" checked={block.allCompanies}
          onChange={e => update({ allCompanies: e.target.checked, companies: [] })} /> All companies (includes companies added in the future)</label>
        {!block.allCompanies && <Selection label="Add company" options={firms} selected={block.companies}
          change={companies => update({ companies })} />}</div>
      <div><div className="sub mb-6">Categories</div>
        <label className="check-row"><input type="checkbox" checked={block.allCategories}
          onChange={e => update({ allCategories: e.target.checked, categories: [] })} /> All categories (includes categories added in the future)</label>
        {!block.allCategories && <Selection label="Add category" options={groups} selected={block.categories}
          change={categories => update({ categories })} />}</div>
    </div>
    <div><label className="check-row"><input type="checkbox" checked={block.editProfile}
      onChange={e => update({ editProfile: e.target.checked })} /> Can edit company profile</label>
      <div className="hint">Includes company details, risk, banking, service providers, shareholders, directors, beneficial owners and relationships. Without it the user can still view the profile.</div>
    </div>
  </section>
}

function snapshot(value: string | null, firms: api.Choice[], groups: api.Choice[]) {
  const data = JSON.parse(value ?? 'null') as { Name: string; Description?: string; Blocks?: {
    AllCompanies: boolean; Companies: string[]; AllCategories: boolean; Categories: string[]; EditProfile: boolean
  }[] } | null
  if (!data) return '—'
  return <>{data.Name} {data.Description}
    {data.Blocks?.map((b, i) => <div className="sub" key={i}>
      {b.AllCompanies ? 'All companies' : b.Companies.map(id => label(firms, id)).join(', ')} · {b.AllCategories ? 'All categories' : b.Categories.map(id => label(groups, id)).join(', ')} · {b.EditProfile ? 'Edit profile' : 'View profile'}
    </div>)}</>
}

function Editor({ role, firms, groups, people, members, history }: Details) {
  const tab = role && location.hash === '#users' ? 'Users' : role && location.hash === '#history' ? 'History' : 'Access'
  const [name, setName] = useState(role?.name ?? '')
  const [description, setDescription] = useState(role?.description ?? '')
  const [blocks, setBlocks] = useState(role?.blocks ?? [empty()])
  const [assigned, setAssigned] = useState(role?.users ?? [])
  const [copy, show] = useState(false)
  const modal = useModal()
  const action = useAction()
  const title = role?.name ?? 'Add role'
  const canonical = (items: api.AccessBlock[]) => JSON.stringify(items.map(b =>
    [b.allCompanies, [...b.companies].sort(), b.allCategories, [...b.categories].sort(), b.editProfile]))
  const dirty = !sameIds(assigned, role?.users ?? []) || name !== (role?.name ?? '') ||
    description !== (role?.description ?? '') || canonical(blocks) !== canonical(role?.blocks ?? [empty()])
  useUnsaved(dirty)
  function discardEdits() {
    setName(role?.name ?? '')
    setDescription(role?.description ?? '')
    setBlocks(role?.blocks ?? [empty()])
  }
  async function remove() {
    if (!role || !(await modal.leave())) return
    discardEdits()
    if (!await modal.confirm({ title: 'Delete ' + role.name + '?', kind: 'warn', danger: true, action: 'Delete role',
      body: 'This cannot be undone. Role history will be retained.' })) return
    await api.deleteRole({ path: { id: role.id }, headers: await headers(role.version), throwOnError: true })
    action.saved('Role deleted', '/admin/roles')
  }
  async function save() {
    const options = { headers: await headers(role?.version), throwOnError: true } as const
    if (tab === 'Users' && role) {
      await api.updateMembers({ ...options, path: { id: role.id }, body: { users: assigned } })
      action.saved('Members updated')
    } else {
      const body = { name, description, blocks }
      const result = role ? await api.updateRole({ ...options, path: { id: role.id }, body })
        : await api.createRole({ ...options, body })
      action.saved(role ? 'Role updated' : 'Role created', '/admin/roles/' + result.data.id)
    }
  }
  return <>
    <div className="sub"><Link className="sub" to="/admin/roles">Roles and access</Link> / {title}</div>
    <PageHeader title={title}>
      {role && !role.builtIn && tab === 'Access' && <>
        <Button onClick={async () => { if (await modal.leave()) { discardEdits(); show(true) } }}>Duplicate role</Button>
        <Button disabled={!!role.users.length} title={role.users.length ? 'Remove all members before deleting' : ''} onClick={() => action.run(remove)}>Delete role</Button>
      </>}
      {(tab === 'Users' || (tab === 'Access' && !role?.builtIn)) &&
        <Button primary disabled={action.busy} onClick={() => action.run(save)}>{tab === 'Users' ? 'Save members' : 'Save role'}</Button>}
    </PageHeader>
    {tab === 'Users' && <FieldMessage message={action.error} />}
    {role && <div className="tabs">{['Access', 'Users', 'History'].map(t =>
      <Link key={t} className={'tab' + (tab === t ? ' on' : '')} to={'#' + t.toLowerCase()}>
        {t}{t === 'Users' && ' (' + members.length + ')'}</Link>)}</div>}
    {tab === 'Access' && (role?.builtIn ? <div className="card">Full access to all companies, categories, profiles and administration. Manage membership in Users.</div> : <>
      <div className="fg">
        <FormField label="Role name"><input value={name} required onChange={e => setName(e.target.value)} /></FormField>
        <FormField label="Description"><input value={description} placeholder="Optional" onChange={e => setDescription(e.target.value)} /></FormField>
      </div>
      {action.field === 'name' && <FieldMessage message={action.error} />}
      <div className="card card--inset"><strong>How access works</strong>
        <div className="li no-border-top">Each block pairs companies with categories. A category chosen for one company never applies to another company.</div>
        <div className="li">Having a category on a company allows viewing and editing its tasks and documents in that category.</div>
        <div className="li">Access from several blocks and roles is combined. An item with several categories is open to anyone with the company and any one of its categories.</div>
        <div className="li">Everyone with a block for a company can view its profile. Administration access comes only from the System administrator role.</div>
      </div>
      <div className="row"><h2 className="m-0">Access blocks</h2><Button onClick={() => setBlocks([...blocks, empty()])}>Add block</Button></div>
      {action.field !== 'name' && <FieldMessage message={action.error} />}
      {blocks.map((block, i) => <AccessBlockEditor key={block.id ?? i} index={i + 1} block={block} firms={firms} groups={groups}
        remove={() => setBlocks(blocks.filter((_, j) => j !== i))}
        update={patch => setBlocks(blocks.map((b, j) => i === j ? { ...b, ...patch } : b))} />)}
    </>)}
    {tab === 'Users' && <>
      <select className="self-start" aria-label="Add user" value="" onChange={e => setAssigned([...assigned, e.target.value])}>
        <option disabled value="">Add user</option>
        {people.filter(p => !assigned.includes(p.id)).map(p => <option key={p.id} value={p.id}>{p.name} · {p.email}</option>)}
      </select>
      <DataTable columns={['Name','Email','Status','']}>
        {people.filter(p => assigned.includes(p.id)).map(p => <tr key={p.id}><td>{p.name}</td><td>{p.email}</td><td><StatusPill status={p.status!} /></td>
          <td><Button aria-label={'Remove ' + p.name} onClick={() => setAssigned(assigned.filter(id => id !== p.id))}>Remove</Button></td></tr>)}
        {!assigned.length && <tr><td colSpan={4}>No members.</td></tr>}
      </DataTable>
    </>}
    {tab === 'History' && <DataTable columns={['When','Changed by','Action','Before','After']}>
      {history.map((entry, i) => <tr key={i}><td>{date(entry.occurredAt)}</td><td>{entry.actor}</td><td>{entry.action}</td>
        <td>{snapshot(entry.before, firms, groups)}</td><td>{snapshot(entry.after, firms, groups)}</td></tr>)}
      {!history.length && <tr><td colSpan={5}>No recorded changes.</td></tr>}
    </DataTable>}
    {role && copy && <Duplicate role={role} close={() => show(false)} />}
  </>
}
