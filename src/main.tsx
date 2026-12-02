import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import App from './App.tsx'
import { iniciarDados } from './data/iniciar'
import './index.css'

void iniciarDados()
// Guarda o app no aparelho para abrir sem internet e atualiza sozinho.
registerSW({ immediate: true })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
