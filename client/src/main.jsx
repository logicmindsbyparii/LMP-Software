import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import App from './App';
import AutoUpdate from './components/AutoUpdate';
import { AuthProvider } from './context/AuthContext';
import { ConfirmProvider } from './components/ui';
import './index.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <ConfirmProvider>
          <App />
          <AutoUpdate />
          <Toaster
            position="top-right"
            containerStyle={{ top: 84 }}
            toastOptions={{
              style: { fontSize: '13.5px', fontWeight: 600, color: '#0a2233', borderRadius: '14px', background: '#eef4f9', boxShadow: '0 24px 48px -20px rgba(6,35,56,.4)' },
              success: { iconTheme: { primary: '#059669', secondary: '#fff' } },
            }}
          />
        </ConfirmProvider>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>
);
