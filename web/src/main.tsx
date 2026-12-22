import { startLanguage } from './i18n'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/nunito-sans'
import './style.css'
import { Workspace } from './Workspace'
import { startUpdates } from './updates'
if (location.pathname === '/update.html')
  history.replaceState(history.state, '', '/' + location.search + location.hash)
const stopLanguage = startLanguage()
const root = createRoot(document.getElementById('root')!)
root.render(<Workspace />)
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    stopLanguage()
    root.unmount()
  })
if (import.meta.env.PROD && 'serviceWorker' in navigator) startUpdates().catch(console.warn)
