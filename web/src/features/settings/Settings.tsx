import { useState } from 'react'
import { Check, ImagePlus, Pencil, Send, X } from 'lucide-react'
import { getSettings, saveSettings, getDelivery, saveDelivery, testEmail, type Branding } from '../../api/generated'
import { useModal, useUnsaved } from '../../components/Modal'
import { BrandLogo } from '../../components/Shell'
import { Button, FieldMessage, PageHeader } from '../../components/ui'
import { DataTable } from '../../components/admin'
import { headers, message, useAction, useData } from '../admin/data'

async function decode(file: File) {
  if (!['image/png','image/jpeg','image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024)
    throw Error('Choose a PNG, JPEG or WebP file up to 5 MB.')
  const image = await createImageBitmap(file)
  try {
    const scale = Math.min(1, 384 / Math.max(image.width, image.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.width * scale))
    canvas.height = Math.max(1, Math.round(image.height * scale))
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/png').split(',')[1]
  } finally { image.close() }
}

async function load() {
  const [brand, mail] = await Promise.all([getSettings({ throwOnError: true }), getDelivery({ throwOnError: true })])
  return { brand: brand.data, mail: mail.data }
}
type Row = { key: string; label: string; value?: string; secret?: boolean; configured?: boolean; fixed?: boolean; hint?: string }
type Props = { update: (brand: Branding) => void }
export function Settings({ update }: Props) {
  const { data, error } = useData(load, '')
  return data ? <Editor {...data} update={update} /> : <div>{error || 'Loading settings…'}</div>
}
function Editor({ brand, mail, update }: Props & Awaited<ReturnType<typeof load>>) {
  const [saved, setSaved] = useState(brand)
  const [delivery, setDelivery] = useState(mail)
  const [editing, setEditing] = useState<Row>()
  const [draft, setDraft] = useState('')
  const [logo, setLogo] = useState<string | null>(null)
  const [remove, setRemove] = useState(false)
  const [issue, setIssue] = useState('')
  const [loading, setLoading] = useState(false)
  const modal = useModal()
  const dirty = !!editing && (draft !== (editing.value ?? '') || !!logo || remove)
  useUnsaved(dirty)
  const action = useAction()
  const busy = loading || action.busy
  function edit(row?: Row) {
    setEditing(row); setDraft(row?.value ?? ''); setLogo(null); setRemove(false); setIssue('')
  }
  const branding: Row[] = [
    { key:'productName', label:'System name', value:saved.productName },
    { key:'companyName', label:'Company name', value:saved.companyName },
    { key:'logo', label:'Company logo' },
  ]
  const security: Row[] = [
    { key:'defaultPassword', label:'Default password', secret:true, configured:delivery.hasDefault,
      hint:'6–128 characters. This password is emailed to every user whose password you reset.' },
    { key:'force', label:'Change password after reset', fixed:true, value:'Required at next sign-in' },
  ]
  const email: Row[] = [
    { key:'host', label:'SMTP host', value:delivery.host, hint:'Changing the host clears the SMTP credentials.' },
    { key:'port', label:'SMTP port', value:String(delivery.port), hint:'Changing the port clears the SMTP credentials.' },
    { key:'username', label:'SMTP username', secret:true, configured:delivery.hasUsername, hint:'Changing the username clears the SMTP password.' },
    { key:'smtpPassword', label:'SMTP password', secret:true, configured:delivery.hasPassword },
    { key:'tls', label:'Encryption', fixed:true, value:'STARTTLS required' },
    { key:'senderName', label:'Sender name', value:delivery.senderName },
    { key:'senderEmail', label:'Sender email', value:delivery.senderEmail },
    { key:'applicationUrl', label:'Application URL', value:delivery.applicationUrl, hint:'Enter the HTTPS base URL users can reach.' },
  ]
  async function save() {
    setIssue('')
    try { await persist() } catch (error) {
      if ((error as {status?:number}).status !== 400) throw error
      setIssue(message(error))
    }
  }
  async function persist() {
    if (!editing || !dirty || loading) return
    const key = editing.key
    if (branding.some(row => row.key === key)) {
      const { data } = await saveSettings({ body: {
        productName:key === 'productName' ? draft : saved.productName,
        companyName:key === 'companyName' ? draft : saved.companyName, logo, removeLogo:remove,
      }, headers:await headers(saved.version), throwOnError:true })
      setSaved(data); update(data)
    } else {
      const { data } = await saveDelivery({ body:{ key, value:draft }, headers:await headers(delivery.version), throwOnError:true })
      setDelivery(data)
    }
    edit()
    await modal.notify({ kind:'ok', title:'System settings saved', body:editing.label + ' updated.' })
  }
  async function sendTest() {
    if (!await modal.confirm({ title:'Send test email?', body:'Send a test to your signed-in email address using the saved settings.', action:'Send test email' })) return
    await testEmail({ headers:await headers(), throwOnError:true })
    await modal.notify({ kind:'ok', title:'Test email submitted', body:'The mail server accepted your message. Check your inbox.' })
  }
  const preview = logo ? <img className="brand-logo" alt="New company logo" src={'data:image/png;base64,' + logo} /> :
    <BrandLogo brand={{ ...saved, hasLogo:saved.hasLogo && !remove }} />
  function control(row: Row) {
    if (row.key !== 'logo') return <>
      <input autoFocus aria-label={row.label} value={draft} disabled={busy}
        type={row.secret ? 'password' : 'text'} autoComplete={row.secret ? 'new-password' : 'off'}
        maxLength={row.key === 'defaultPassword' ? 128 : 1024}
        onChange={e => { setIssue(''); setDraft(e.target.value) }} onKeyDown={e => {
          if (e.key === 'Escape') edit()
          if (e.key === 'Enter' && dirty) void action.run(save)
        }} />
      {row.hint && <div className="hint mt-8">{row.hint}</div>}
    </>
    return <>
      <div className="bar items-center">{preview}
        <label className="btn link-button upload"><ImagePlus size={17}/>Upload logo
          <input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={async e => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (!file) return
            setLoading(true); setIssue('')
            try { setLogo(await decode(file)); setRemove(false) }
            catch { setIssue('Choose a valid PNG, JPEG or WebP file up to 5 MB.') }
            finally { setLoading(false) }
          }} /></label>
        {(logo || (saved.hasLogo && !remove)) && <Button disabled={busy} onClick={() => { setLogo(null); setRemove(saved.hasLogo); setIssue('') }}>Remove</Button>}
      </div><div className="hint mt-8">PNG, JPEG or WebP, up to 5 MB. Visible on the sign-in screen.</div>
    </>
  }
  function group(title: string, rows: Row[]) {
    return <section className="settings-grid">
      <div className="settings-heading"><h2>{title}</h2>
        {rows === email && <Button disabled={busy || dirty} onClick={() => action.run(sendTest)}><Send size={16}/>Send test email</Button>}
      </div>
      <DataTable columns={['Setting','Current value','Action']}>{rows.map(row => {
        const active = row.key === editing?.key
        return <tr key={row.key}>
          <td>{row.label}</td>
          <td>{active ? <>{control(row)}<FieldMessage message={issue}/></> :
            row.key === 'logo' ? preview : row.secret ? row.configured ? '••••••••' : 'Not set' : row.value || 'Not set'}</td>
          <td><div className="setting-actions">{active ? <>
            <Button aria-label="Save" title="Save" disabled={busy || !dirty} onClick={() => action.run(save)}><Check size={18}/></Button>
            <Button aria-label="Cancel" title="Cancel" disabled={busy} onClick={() => edit()}><X size={18}/></Button>
          </> : !row.fixed && <Button aria-label={'Edit ' + row.label} title={'Edit ' + row.label} disabled={busy}
            onClick={async () => { if (await modal.leave()) edit(row) }}><Pencil size={16}/></Button>}</div></td>
        </tr>
      })}</DataTable>
    </section>
  }
  return <>
    <PageHeader title="Master setup" />
    {group('Branding', branding)}
    {group('Security', security)}
    {group('Email configuration', email)}
  </>
}
