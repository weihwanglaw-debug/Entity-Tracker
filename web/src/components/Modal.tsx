import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useBlocker } from 'react-router'

type Kind = 'ok' | 'warn' | 'err' | 'info'
type Options = { title: string; body: string; kind?: Kind; action?: string; cancel?: string; danger?: boolean }
type Request = Options & { id: number; resolve: (value: boolean) => void }
type Modal = {
  notify: (options: Options) => Promise<boolean>
  confirm: (options: Options) => Promise<boolean>
  choose: (options: Options) => Promise<boolean>
  leave: () => Promise<boolean>
  changed: (key: symbol, dirty: boolean) => void
  clear: () => void
  problem: (error: unknown, retry?: () => void) => Promise<void>
}
const Context = createContext<Modal | null>(null)
export function useModal() { return useContext(Context)! }

export function useUnsaved(dirty: boolean) {
  const { changed } = useModal()
  const [key] = useState(Symbol)
  useEffect(() => {
    changed(key, dirty)
    return () => changed(key, false)
  }, [dirty, key, changed])
}

export function sameIds(a: string[], b: string[]) {
  return a.length === b.length && a.every(id => b.includes(id))
}

function Message({ item, close }: { item: Request; close: (answer: boolean) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const kind = item.kind ?? 'info'
  useEffect(() => {
    const origin = document.activeElement as HTMLElement
    const buttons = ref.current!.querySelectorAll('button')
    buttons[item.danger || item.cancel === 'Keep editing' ? 0 : buttons.length - 1].focus()
    const timer = kind === 'ok' && !item.cancel ? window.setTimeout(() => close(true), 2400) : undefined
    return () => { clearTimeout(timer); origin?.focus() }
  }, [close, item, kind])
  return <div className="scrim scrim--fixed scrim--center" onPointerDown={e => {
    if (!item.cancel && e.target === e.currentTarget) close(false)
  }}>
    <div className={'dlg dlg--sm dlg--' + kind} ref={ref} role="alertdialog" aria-modal="true"
      aria-labelledby="notice-title" aria-describedby="notice-body" onKeyDown={e => {
        if (e.key === 'Escape') { e.preventDefault(); close(false) }
        if (e.key === 'Tab') {
          e.preventDefault()
          const buttons = ref.current!.querySelectorAll('button')
          buttons[document.activeElement === buttons[0] ? buttons.length - 1 : 0].focus()
        }
      }}>
      <div className={'modal__kind modal__kind--' + kind}>{({ ok: 'Saved', warn: 'Attention', err: 'Error', info: 'Information' })[kind]}</div>
      <h2 className="m-0" id="notice-title">{item.title}</h2>
      <div className="modal__body" id="notice-body">{item.body}</div>
      <div className="actions-end">
        {item.cancel && <button className="btn" onClick={() => close(false)}>{item.cancel}</button>}
        <button className={item.danger ? 'btn danger' : 'btn p'} onClick={() => close(true)}>{item.action ?? 'OK'}</button>
      </div>
    </div>
  </div>
}

export function ModalProvider({ children }: { children: ReactNode }) {
  const [queue, setQueue] = useState<Request[]>([])
  const dirty = useRef(new Set<symbol>())
  const seq = useRef(0)
  const handling = useRef(false)
  const blocker = useBlocker(useCallback(() => dirty.current.size > 0, []))
  const current = queue[0]
  const close = useCallback((answer: boolean) => {
    if (!current) return
    setQueue(q => q.filter(x => x !== current))
    current.resolve(answer)
  }, [current])
  const api = useMemo<Modal>(() => {
    const notify = (options: Options) => new Promise<boolean>(resolve => {
      const id = ++seq.current
      setQueue(q => [...q, { ...options, id, resolve }])
    })
    const confirm = (options: Options) => notify({ cancel: 'Cancel', ...options })
    const clear = () => dirty.current.clear()
    let ended = false
    return {
      notify, confirm, choose: confirm, clear,
      changed(key, active) { if (active) dirty.current.add(key); else dirty.current.delete(key) },
      async leave() {
        return !dirty.current.size || confirm({ title: 'Unsaved changes', body: 'Leaving will discard your unsaved changes.',
          kind: 'warn', action: 'Discard', cancel: 'Keep editing', danger: true })
      },
      async problem(error, retry) {
        const issue = error as { status?: number; title?: string }
        if (issue?.status === 401) {
          if (ended) return
          ended = true
          await notify({ title: 'Your session has ended', body: 'Sign in again to continue.', action: 'Sign in' })
          clear()
          location.replace('/sign-in')
        } else if (issue?.status === 403) {
          await notify({ title: 'You do not have permission', body: 'Contact your administrator if you need access.', kind: 'warn' })
          clear()
          location.replace('/')
        } else if (issue?.status === 412) {
          if (await confirm({ title: 'This record was changed', body: 'Another user saved changes. Reloading will discard your edits.', kind: 'warn', action: 'Reload latest' })) {
            clear()
            location.reload()
          }
        } else if (issue?.status === 409) {
          await notify({ title: 'Cannot complete this action', body: issue.title || 'Check the record and try again.', kind: 'warn' })
        } else if (issue?.status === 404) {
          await notify({ title: 'Record unavailable', body: 'This record may have been removed.', kind: 'warn' })
        } else {
          const options: Options = { title: 'Unable to complete the request', body: 'Check your connection and try again.', kind: 'err' }
          if (!retry) await notify(options)
          else if (await confirm({ ...options, action: 'Retry' })) retry()
        }
      },
    }
  }, [])
  useEffect(() => {
    if (blocker.state !== 'blocked' || handling.current) return
    handling.current = true
    api.leave().then(ok => {
      handling.current = false
      if (ok) { api.clear(); blocker.proceed() } else blocker.reset()
    })
  }, [api, blocker])
  useEffect(() => {
    function warn(e: BeforeUnloadEvent) {
      if (dirty.current.size) { e.preventDefault(); e.returnValue = true }
    }
    window.addEventListener('beforeunload', warn)
    const saved = sessionStorage.getItem('savedNotice')
    if (saved) {
      sessionStorage.removeItem('savedNotice')
      void api.notify({ kind: 'ok', title: saved, body: 'Your changes have been saved.' })
    }
    return () => window.removeEventListener('beforeunload', warn)
  }, [api])
  return <Context.Provider value={api}>
    <div inert={!!current}>{children}</div>
    {current && <Message key={current.id} item={current} close={close} />}
  </Context.Provider>
}
