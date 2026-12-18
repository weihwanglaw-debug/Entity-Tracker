import { useState, type FormEvent } from 'react'
import { ImagePlus } from 'lucide-react'
import { getSettings, saveSettings, type Branding } from '../../api/generated'
import { useModal, useUnsaved } from '../../components/Modal'
import { BrandLogo } from '../../components/Shell'
import { Button, Card, FieldMessage, FormField, PageHeader } from '../../components/ui'
import { headers, useAction, useData } from '../admin/data'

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

async function load() { return (await getSettings({ throwOnError: true })).data }
export function Settings({ update }: { update: (brand: Branding) => void }) {
  const { data, error } = useData(load, '')
  return data ? <Editor initial={data} update={update} /> : <div>{error || 'Loading settings…'}</div>
}
function Editor({ initial, update }: { initial: Branding; update: (brand: Branding) => void }) {
  const [saved, setSaved] = useState(initial)
  const [name, setName] = useState(initial.productName)
  const [company, setCompany] = useState(initial.companyName)
  const [logo, setLogo] = useState<string | null>(null)
  const [remove, setRemove] = useState(false)
  const [issue, setIssue] = useState('')
  const [loading, setLoading] = useState(false)
  const action = useAction()
  const modal = useModal()
  const dirty = name !== saved.productName || company !== saved.companyName || !!logo || remove
  useUnsaved(dirty)
  function reset(value: Branding) {
    setCompany(value.companyName); setName(value.productName); setLogo(null); setRemove(false); setIssue('')
  }
  function submit(e: FormEvent) {
    e.preventDefault()
    if (!dirty || loading) return
    void action.run(async () => {
      const { data } = await saveSettings({ body: { productName: name, companyName: company, logo, removeLogo: remove },
        headers: await headers(saved.version), throwOnError: true })
      setSaved(data); reset(data); update(data)
      await modal.notify({ kind: 'ok', title: 'System settings saved', body: 'The new branding is now in use.' })
    })
  }
  return <>
    <PageHeader title="Master setup" />
    <form className="settings-form" onSubmit={submit}><Card>
      <h2>System settings</h2>
      <div className="stack-16">
        <FormField label="System name"><input value={name} maxLength={80} required pattern=".*\S.*" onChange={e => setName(e.target.value)} /></FormField>
        {action.field === 'productName' && <FieldMessage message={action.error} />}
        <FormField label="Company name"><input value={company} maxLength={120} onChange={e => setCompany(e.target.value)} /></FormField>
        {action.field === 'companyName' && <FieldMessage message={action.error} />}
        <div><h2>Company logo</h2><div className="bar items-center">
          {logo ? <img className="brand-logo" alt="New company logo" src={'data:image/png;base64,' + logo} /> :
            <BrandLogo brand={{ ...saved, hasLogo: saved.hasLogo && !remove }} />}
          <label className="btn link-button upload"><ImagePlus size={17}/>Upload logo
            <input type="file" accept="image/png,image/jpeg,image/webp" disabled={loading} onChange={async e => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (!file) return
              setLoading(true); setIssue('')
              try { setLogo(await decode(file)); setRemove(false) }
              catch { setIssue('Choose a valid PNG, JPEG or WebP file up to 5 MB.') }
              finally { setLoading(false) }
            }} /></label>
          {(logo || (saved.hasLogo && !remove)) && <Button disabled={loading} onClick={() => { setLogo(null); setRemove(saved.hasLogo); setIssue('') }}>Remove</Button>}
        </div><div className="hint mt-8">PNG, JPEG or WebP, up to 5 MB. Visible on the sign-in screen.</div>
        <FieldMessage message={issue} /></div>
        {!['productName','companyName'].includes(action.field) && <FieldMessage message={action.error} />}
        <div className="actions-end"><Button disabled={loading || action.busy} onClick={() => reset(saved)}>Cancel</Button>
          <Button primary type="submit" disabled={!dirty || loading || action.busy}>Save</Button></div>
      </div>
    </Card></form>
  </>
}
