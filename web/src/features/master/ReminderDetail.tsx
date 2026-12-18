import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { getReminder, type MasterEdit, type MasterRow } from '../../api/generated'
import { DataTable } from '../../components/admin'
import { useModal, useUnsaved } from '../../components/Modal'
import { Button, Card, FieldMessage, FormField, PageHeader } from '../../components/ui'
import { useAction, useData } from '../admin/data'
import { ActiveSelect, persist, reminderPath } from './MasterLists'

async function load(id:string) {
  if (id === 'new') return {}
  return {row:(await getReminder({path:{id},throwOnError:true})).data}
}
export function ReminderDetail() {
  const {id} = useParams()
  const {data,error} = useData(load,id!)
  return data ? <Editor key={id} row={data.row}/> : <div>{error || 'Loading…'}</div>
}
const blank:MasterEdit = {name:'',description:'',active:true,steps:[{daysBefore:'',repeatDays:''}],overdueDays:1,escalationDays:null}
function Editor({row}:{row?:MasterRow}) {
  const navigate = useNavigate()
  const action = useAction()
  const original = row?.entry ?? blank
  const [entry,set] = useState(original)
  const steps = entry.steps ?? []
  const title = row?.entry.name ?? 'Add reminder type'
  const [invalid,setInvalid] = useState('')
  const modal = useModal()
  useUnsaved(JSON.stringify(entry)!==JSON.stringify(original))
  const patch = (fields:Partial<MasterEdit>)=>{set({...entry,...fields}); setInvalid('')}
  function change(index:number,key:'daysBefore'|'repeatDays',value:string) {
    patch({steps:steps.map((s,i)=>i===index?{...s,[key]:value===''?'':Number(value)}:s)})
  }
  async function save() {
    if (steps.some(step=>[step.daysBefore,step.repeatDays].some(v=>v==='' || !Number.isInteger(Number(v))))) {
      setInvalid('Enter whole days for each step.')
      return
    }
    await persist('reminder-types',entry,row)
    action.saved('Reminder type saved',reminderPath)
  }
  return <>
    <div className="sub"><Link className="sub" to={reminderPath}>Reminder types</Link> / {title}</div>
    <PageHeader title={title}>
      <Button disabled={action.busy} onClick={()=>{modal.clear(); navigate(reminderPath)}}>Cancel</Button>
      <Button primary disabled={action.busy} onClick={()=>action.run(save)}>Save</Button>
    </PageHeader>
    <Card><h2>Basics</h2><div className="fg">
      <FormField label="Name (required)"><input required maxLength={200} value={entry.name} onChange={e=>patch({name:e.target.value})}/>
        {action.field==='name' && <FieldMessage message={action.error}/>}</FormField>
      <FormField label="Status"><ActiveSelect active={entry.active} change={active=>patch({active})}/></FormField>
      <FormField label="Description"><input value={entry.description} onChange={e=>patch({description:e.target.value})}/></FormField>
    </div></Card>
    <div className="reminder-steps"><div className="row mb-8"><h2 className="m-0">Reminder steps (required)</h2>
      <Button onClick={()=>patch({steps:[...steps,{daysBefore:'',repeatDays:''}]})}>Add step</Button></div>
      <DataTable columns={['Starts (days before due)','Repeats every (days)','']}>
        {steps.map((step,i)=><tr key={i}>
          <td><input className="input-xs" type="number" min="0" aria-label="Starts" value={step.daysBefore}
            onChange={e=>change(i,'daysBefore',e.target.value)}/></td>
          <td><input className="input-xs" type="number" min="1" aria-label="Repeats" value={step.repeatDays}
            onChange={e=>change(i,'repeatDays',e.target.value)}/></td>
          <td><Button disabled={steps.length===1} onClick={()=>patch({steps:steps.filter((_,j)=>j!==i)})}>Remove</Button></td>
        </tr>)}
      </DataTable>
      <FieldMessage message={invalid || (action.field==='steps'?action.error:'')}/>
      <div className="hint mt-6">Start with the earliest reminder and work towards the due date. Zero means the due date.</div>
    </div>
    <Card><h2>When overdue</h2><div className="fg">
      <FormField label="Repeat"><select value={entry.overdueDays??1} onChange={e=>patch({overdueDays:Number(e.target.value)})}>
        <option value="1">Every day</option><option value="2">Every 2 days</option><option value="7">Every week</option>
        {![1,2,7].includes(Number(entry.overdueDays)) && <option value={entry.overdueDays??1}>Every {entry.overdueDays} days</option>}
      </select></FormField>
      <FormField label="Escalate after (days overdue)"><input type="number" min="1" value={entry.escalationDays??''}
        onChange={e=>patch({escalationDays:e.target.value===''?null:Number(e.target.value)})}/>
        {action.field==='escalationDays' && <FieldMessage message={action.error}/>}</FormField>
    </div><div className="hint mt-8">Recipients and escalation roles are chosen on each task.</div></Card>
    {!['steps','name','escalationDays'].includes(action.field) && <FieldMessage message={action.error}/>}
    {row && <Card><h2>Used by</h2><div className="sub">No open tasks use this reminder type.</div></Card>}
  </>
}
