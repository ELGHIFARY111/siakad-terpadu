import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { Toaster } from 'sonner';
import { AuthProvider } from './context/AuthContext';
import App from './App';
import './index.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
        <Toaster
          position="bottom-right"
          visibleToasts={1}
          duration={2000}
          toastOptions={{
            classNames: {
              toast: 'bg-surface border border-hairline text-ink shadow-subtle font-sans text-sm',
              success: 'bg-semantic-success-bg border-emerald-200 text-semantic-success',
              error: 'bg-semantic-danger-bg border-rose-200 text-semantic-danger',
            },
          }}
        />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>
);
