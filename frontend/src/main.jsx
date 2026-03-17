import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import { AuthProvider } from './context/AuthContext.jsx'

// Style PrimeReact
import "primereact/resources/themes/lara-light-indigo/theme.css"; // Motyw
import "primereact/resources/primereact.min.css";               // Rdzeń
import "primeicons/primeicons.css";                             // Ikony
import "primeflex/primeflex.css";                               // System układu (CSS)

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AuthProvider>
      <App />
    </AuthProvider>
  </React.StrictMode>,
)