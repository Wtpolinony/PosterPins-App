import { createRoot } from 'react-dom/client'
import './styles.css'
createRoot(document.getElementById('root')!).render(<h1>PosterPins</h1>)
if (import.meta.env.PROD && 'serviceWorker' in navigator)
  void navigator.serviceWorker.register('./sw.js')
