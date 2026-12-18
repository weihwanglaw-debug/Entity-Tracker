import { useState, type ReactNode } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router'
import * as api from '../../api/generated'
import { DataTable, Pager, Selection, StatusPill } from '../../components/admin'
import { Button, Card, FieldMessage, PageHeader } from '../../components/ui'
import { useModal, useUnsaved } from '../../components/Modal'
import { categories, headers, label, useAction, useData } from '../admin/data'

const definitions: Record<string, { title: string; subtitle: string; columns: string[] }> = {
  'obligation-types': { title:'Obligation types', subtitle:'The names users pick when adding an obligation or task',
    columns:['Obligation type','Default category (optional)'] },
  'reminder-types': { title:'Reminder types', subtitle:'When reminders are sent and when overdue tasks are escalated',
    columns:['Reminder type','Steps','When overdue','Used by'] },
  categories: { title:'Categories', subtitle:'Groups used on documents and tasks, and to decide who can see what',
    columns:['Category','Description'] },
  'document-types': { title:'Document types', subtitle:'What kind of document it is, with default categories and settings',
    columns:['Document type','Group','Default categories','Needs expiry date','Maximum age (days)'] },
  'service-providers': { title:'Service providers', subtitle:'Registered agents and company secretaries used by the companies',
    columns:['Provider','Type','Jurisdiction','Contact person','Email','Appointed','Contract expiry'] },
}
const groups = ['Corporate secretarial','Legal','Finance','HR/Admin','Assets']
const kinds = ['Registered agent','Corporate secretary','Corporate secretary (outsourced)']
export const reminderPath = '/master/reminder-types'
export function ActiveSelect({ active, change }: { active:boolean; change:(active:boolean)=>void }) {
  return <select aria-label="Status" className="select-sm" value={active ? 'Active' : 'Inactive'}
    onChange={e => change(e.target.value === 'Active')}><option>Active</option><option>Inactive</option></select>
}
export async function persist(list:string, entry:api.MasterEdit, row?:api.MasterRow) {
  const options = { headers:await headers(row?.version), body:entry, throwOnError:true } as const
  if (row) await api.updateMaster({ ...options, path:{list,id:row.id} })
  else await api.createMaster({ ...options, path:{list} })
}
async function load(key:string) {
  const { list, query } = JSON.parse(key)
  return (await api.listMaster({ path:{list}, query, throwOnError:true })).data
}
export function MasterLists() {
  const { list = '' } = useParams()
  return Object.hasOwn(definitions,list) ? <Grid key={list} list={list}/> : <Navigate to="/master" replace/>
}
function Grid({ list }: {list:string}) {
  const navigate = useNavigate()
  const modal = useModal()
  const {title, subtitle, columns} = definitions[list]
  const reminders = list === 'reminder-types'
  const docs = list === 'document-types'
  const providers = list === 'service-providers'
  const [query,setQuery] = useState({ Page:1, Search:'', SortBy:docs ? 'group' : 'name', active:undefined as boolean|undefined })
  const [refresh,reload] = useState(0)
  const {data,error} = useData(load, JSON.stringify({ list,query,refresh }))
  const [editor,edit] = useState<{row?:api.MasterRow} | null>(null)
  const deletion = useAction()
  const add = 'Add ' + columns[0].toLowerCase()
  async function remove(row:api.MasterRow) {
    if (!await modal.confirm({title:'Delete ' + row.entry.name + '?',body:'This entry will be permanently removed.',danger:true,action:'Delete',kind:'warn'})) return
    await api.deleteMaster({path:{list,id:row.id},headers:await headers(row.version),throwOnError:true})
    if (data?.items.length === 1 && query.Page > 1) setQuery({...query,Page:query.Page-1})
    else reload(refresh+1)
  }
  function saved() {
    edit(null)
    reload(refresh+1)
    void modal.notify({kind:'ok',title:columns[0] + ' saved',body:'Your changes have been saved.'})
  }
  const choices = useData(loadChoices,list + ':' + refresh)
  const options = choices.data ?? []
  const allColumns = [...columns,'Status','']
  return <>
    <div className="seg self-start master-tabs">{Object.entries(definitions).map(([key,d]) =>
      <Link key={key} className={list === key ? 'on' : ''} to={'/master/'+key}>{d.title}</Link>)}</div>
    <PageHeader title={title} subtitle={subtitle}>
      <Button primary disabled={!!editor || !data || !choices.data} onClick={() => reminders ? navigate(reminderPath+'/new') : edit({})}>{add}</Button>
    </PageHeader>
    {reminders && <Card><strong>Reminder types set timing only</strong>
      <div className="sub">Choose recipients and escalation roles on each task.</div></Card>}
    <div className="bar master-filter">
      <input type="search" aria-label={'Search '+title} placeholder={'Search '+title.toLowerCase()} value={query.Search} disabled={!!editor}
        onChange={e=>setQuery({...query,Page:1,Search:e.target.value})}/>
      <select aria-label="Filter by status" disabled={!!editor} value={String(query.active)} onChange={e=>setQuery({...query,Page:1,
        active:e.target.value === 'undefined' ? undefined : e.target.value === 'true'})}>
        <option value="undefined">All statuses</option><option value="true">Active</option><option value="false">Inactive</option>
      </select>
      {providers && <select aria-label="Sort providers" disabled={!!editor} value={query.SortBy}
        onChange={e=>setQuery({...query,Page:1,SortBy:e.target.value})}>
        <option value="name">Provider name</option><option value="expiry">Earliest expiry</option></select>}
    </div>
    {error || choices.error ? <FieldMessage message={error || choices.error || ''}/> : !data || !choices.data ? 'Loading…' :
      <div className="master-grid">
        <DataTable columns={allColumns}>
          {editor && !editor.row && <EditRow list={list} options={options} cancel={()=>edit(null)} saved={saved}/>}
          {data.items.map((row,i) => <Group key={row.id} heading={docs && row.entry.heading !== data.items[i-1]?.entry.heading ? row.entry.heading : ''} span={allColumns.length}>
            {editor?.row?.id === row.id ? <EditRow row={row} list={list} options={options} cancel={()=>edit(null)} saved={saved}/> :
              <tr><td data-label={columns[0]}>{row.entry.name}</td><Values list={list} row={row} options={options}/>
                <td data-label="Status"><StatusPill status={row.entry.active ? 'Active' : 'Inactive'}/></td>
                <td><div className="cluster">
                  <Button disabled={!!editor || deletion.busy || !choices.data} onClick={()=>reminders ? navigate(reminderPath+'/'+row.id) : edit({row})}>{reminders ? 'Open' : 'Edit'}</Button>
                  <Button disabled={!!editor || deletion.busy} onClick={()=>deletion.run(()=>remove(row))}>Delete</Button>
                </div></td></tr>}
          </Group>)}
          {!data.items.length && !editor && <tr><td colSpan={allColumns.length}>No matching entries.</td></tr>}
        </DataTable>
        {!editor && <Pager page={query.Page} total={Number(data.total)} change={Page=>setQuery({...query,Page})}/>}
      </div>}
  </>
}
async function loadChoices(key:string) {
  return key.startsWith('document-types:') || key.startsWith('obligation-types:') ? categories() : []
}
function Group({heading,span,children}:{heading?:string;span:number;children:ReactNode}) {
  return <>{heading && <tr><th scope="rowgroup" colSpan={span}>{heading}</th></tr>}{children}</>
}
function interval(days?:number|string|null) { return Number(days) === 1 ? 'every day' : 'every '+days+' days' }
function Values({list,row,options}:{list:string;row:api.MasterRow;options:api.Choice[]}) {
  const e = row.entry
  if (list === 'categories') return <td data-label="Description">{e.description || '—'}</td>
  if (list === 'reminder-types') return <>
    <td data-label="Steps">{e.steps?.map(s=><div key={s.daysBefore}>{Number(s.daysBefore) ? s.daysBefore+' days before' : 'On the due date'}, {interval(s.repeatDays)}</div>)}</td>
    <td data-label="When overdue">Repeat {interval(e.overdueDays)}{e.escalationDays ? '. Escalate after '+e.escalationDays+' days' : ''}</td>
    <td data-label="Used by">0 open tasks</td></>
  if (list === 'service-providers') {
    const days = Number(row.daysToExpiry)
    return <><td data-label="Type">{e.kind}</td><td data-label="Jurisdiction">{e.jurisdiction}</td><td data-label="Contact">{e.contact || '—'}</td><td data-label="Email">{e.email || '—'}</td>
      <td data-label="Appointed">{e.appointed || '—'}</td><td data-label="Contract expiry">{e.contractExpiry || '—'}
        {e.active && row.daysToExpiry != null && days <= 60 && <div><span className={'pill '+(days<0?'err':'warn')}>
          {days<0?'Expired':days===0?'Expires today':'Expires in '+days+(days===1?' day':' days')}</span></div>}</td></>
  }
  const chips = <td data-label="Default categories">{e.categories?.length ? e.categories.map(id=><span key={id} className="chip">{label(options,id)}
    {options.find(o=>o.id===id)?.active === false && ' (inactive)'}</span>) : '—'}</td>
  return list === 'obligation-types' ? chips : <><td data-label="Group">{e.heading}</td>{chips}<td data-label="Needs expiry date">{e.needsExpiry?'Yes':'No'}</td><td data-label="Maximum age (days)">{e.maximumAgeDays ?? 'None'}</td></>
}

function EditRow({list,row,options,cancel,saved}:{list:string;row?:api.MasterRow;options:api.Choice[];cancel:()=>void;saved:()=>void}) {
  const original:api.MasterEdit = row?.entry ?? {name:'',active:true,...(list==='document-types'?{heading:groups[0]}:list==='service-providers'?{kind:kinds[0]}:{})}
  const [entry,set] = useState(original)
  const action = useAction()
  const [ageIssue,setAgeIssue] = useState('')
  const normalized = (value:api.MasterEdit) => JSON.stringify({...value,description:value.description??'',categories:[...value.categories??[]].sort(),
    needsExpiry:!!value.needsExpiry,maximumAgeDays:value.maximumAgeDays==null?null:Number(value.maximumAgeDays),
    appointed:value.appointed??null,contractExpiry:value.contractExpiry??null,contact:value.contact??'',email:value.email??'',jurisdiction:value.jurisdiction??''})
  useUnsaved(normalized(original)!==normalized(entry))
  const patch = (fields:Partial<api.MasterEdit>)=>set({...entry,...fields})
  const error = (key:string)=> <FieldMessage message={key==='maximumAgeDays' && ageIssue ? ageIssue : action.field===key ? action.error : ''}/>
  function input(key:keyof api.MasterEdit,title:string,type='text') {
    return <td data-label={title}><input className="input-sm" type={type} aria-label={title} autoFocus={key==='name'}
      value={String(entry[key]??'')} disabled={action.busy || (key==='maximumAgeDays' && entry.needsExpiry)}
      onChange={e=>patch({[key]:type==='text'?e.target.value:e.target.value||null})}/>{error(key)}</td>
  }
  function select(key:'heading'|'kind',title:string,values:string[]) {
    return <td data-label={title}><select className="select-sm" aria-label={title} value={entry[key]} onChange={e=>patch({[key]:e.target.value})}>
      {values.map(v=><option key={v}>{v}</option>)}</select>{error(key)}</td>
  }
  return <tr className="master-edit">
    {input('name',definitions[list].columns[0])}
    {list==='categories' && input('description','Description')}
    {list==='obligation-types' && <td data-label="Default category"><select aria-label="Default category" className="select-sm" value={entry.categories?.[0]??''}
      onChange={e=>patch({categories:e.target.value?[e.target.value]:[]})}>
      <option value="">None</option>{options.filter(c=>c.active || row?.entry.categories?.includes(c.id)).map(c=>
        <option key={c.id} value={c.id}>{c.name}{!c.active && ' (inactive)'}</option>)}</select>{error('categories')}</td>}
    {list==='document-types' && <>
      {select('heading','Group',groups)}
      <td data-label="Default categories"><Selection label="Default category" options={options} selected={entry.categories??[]} change={categories=>patch({categories})}/>{error('categories')}</td>
      <td data-label="Needs expiry date"><select aria-label="Needs expiry date" className="select-sm" value={entry.needsExpiry?'Yes':'No'}
        onChange={e=>patch({needsExpiry:e.target.value==='Yes',maximumAgeDays:null})}><option>No</option><option>Yes</option></select></td>
      {input('maximumAgeDays','Maximum age','number')}</>}
    {list==='service-providers' && <>
      {select('kind','Type',kinds)}{input('jurisdiction','Jurisdiction')}{input('contact','Contact person')}{input('email','Email')}
      {input('appointed','Appointed','date')}{input('contractExpiry','Contract expiry','date')}</>}
    <td data-label="Status"><ActiveSelect active={entry.active} change={active=>patch({active})}/></td>
    <td><div className="cluster"><Button primary disabled={action.busy} onClick={()=>action.run(async()=>{
      if (entry.maximumAgeDays != null && (!Number.isInteger(Number(entry.maximumAgeDays)) || Number(entry.maximumAgeDays) < 1)) {
        setAgeIssue('Enter a positive whole number of days.')
        return
      }
      setAgeIssue('')
      await persist(list,entry,row); saved()
    })}>Save</Button><Button disabled={action.busy} onClick={cancel}>Cancel</Button></div>
    {!action.field && <FieldMessage message={action.error}/>}</td>
  </tr>
}
