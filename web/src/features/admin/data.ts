import { useEffect, useState } from 'react'
import * as api from '../../api/generated'

export function message(error: unknown): string {
  const problem = error as { title?: string; errors?: Record<string, string[]> }
  if (problem?.title === 'Unauthorized' || problem?.title === 'Forbidden') window.location.replace('/')
  return Object.values(problem?.errors ?? {}).flat()[0] ?? problem?.title ?? 'Unable to complete the request. Try again.'
}

export async function headers(version?: number | string) {
  const { data } = await api.getCsrf({ throwOnError: true })
  return { 'X-CSRF': data.token, 'If-Match': String(version ?? '') }
}

export function useData<T>(load: (key: string) => Promise<T>, key: string): { data?: T; error?: string } {
  const [result, set] = useState<{ key: string; data?: T; error?: string }>()
  useEffect(() => {
    let current = true
    load(key).then(data => { if (current) set({ key, data }) },
      error => { if (current) set({ key, error: message(error) }) })
    return () => { current = false }
  }, [load, key])
  return result?.key === key ? result : {}
}

export function useAction() {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function run(work: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setError('')
    try { await work() } catch (e) { setError(message(e)) } finally { setBusy(false) }
  }
  return { error, busy, run }
}

type Page<T> = { items: T[]; total: number | string }
export async function all<T>(get: (query: { PageSize: number; Page: number }) => Promise<{ data: Page<T> }>) {
  const rows: T[] = []
  for (let page = 1; ; page++) {
    const { data } = await get({ PageSize: 200, Page: page })
    rows.push(...data.items)
    if (!data.items.length || rows.length >= Number(data.total)) return rows
  }
}
export const roles = () => all(query => api.listRoles({ query, throwOnError: true }))
export const companies = () => all(query => api.listCompanies({ query, throwOnError: true }))
export const categories = () => all(query => api.listCategories({ query, throwOnError: true }))
export const users = () => all(query => api.listUsers({ query, throwOnError: true }))
export const label = (rows: { id: string; name: string }[], id: string) => rows.find(r => r.id === id)?.name ?? 'Unavailable'
export const date = (value: string) => new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
