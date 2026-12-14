
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { GoogleOAuthProvider } from '@react-oauth/google'
import { GOOGLE_CLIENT_ID } from './googleConfig'
import './index.css'
import App from './App.jsx'
import CommandMenu from './CommandMenu.jsx'
import './theme.css'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}>
      <App />
      <CommandMenu />
    </GoogleOAuthProvider>
  </StrictMode>,
)
