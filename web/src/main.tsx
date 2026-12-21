import { createRoot } from 'react-dom/client'
import '@fontsource-variable/nunito-sans'
import './style.css'
import { Workspace } from './Workspace'
const root = createRoot(document.getElementById('root')!)
root.render(<Workspace />)
if (import.meta.hot) import.meta.hot.dispose(() => root.unmount())
if (import.meta.env.PROD && 'serviceWorker' in navigator)
  navigator.serviceWorker.register('/sw.js').catch(console.warn)
