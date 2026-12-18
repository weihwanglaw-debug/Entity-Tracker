import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router'
import '../../design/styles.css'
import { App } from './App'
import { ModalProvider } from './components/Modal'
import { client } from './api/generated/client.gen'

client.interceptors.error.use((error, response) => ({
  ...(typeof error === 'object' && error !== null ? error : {}),
  status: response?.status ?? 0,
}))

const router = createBrowserRouter([{ path: '*', element: <ModalProvider><App /></ModalProvider> }])
createRoot(document.getElementById('root')!).render(<RouterProvider router={router} />)
