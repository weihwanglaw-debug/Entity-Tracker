import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import '../../design/styles.css'
import { App } from './App'
import { appConfig, currentUser } from './api/generated'

const root = createRoot(document.getElementById('root')!)
async function start() {
  const { data: config } = await appConfig({ throwOnError: true })
  document.title = config.productName
  const { data, response } = await currentUser()
  if (!data && response?.status !== 401) throw new Error()
  root.render(<BrowserRouter><App config={config} account={data} /></BrowserRouter>)
}
start().catch(() => root.render(<main className="main"><h1>Unable to connect</h1>
  <a className="sub" href="/">Try again</a></main>))
