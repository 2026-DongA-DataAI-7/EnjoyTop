import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import './styles/Global.css'
import './styles/Pastel.css'
import { RelationProvider } from './context/RelationContext.jsx'

createRoot(document.getElementById('root')).render(
 <RelationProvider>
    <App />
  </RelationProvider>
)
