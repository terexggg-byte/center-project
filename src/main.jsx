import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './responsive.css'
import App from './App.jsx'
import setupFirebaseErrorHandling from './utils/firebaseErrorHandler'

// تهيئة معالج أخطاء Firebase قبل تحميل التطبيق
setupFirebaseErrorHandling()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
