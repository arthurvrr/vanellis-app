import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { CartProvider } from './lib/cart';
import { CheckoutDraftProvider } from './lib/checkoutDraft';
import { ToastProvider } from './lib/toast';
import { aplicarMarca } from './lib/marca';
import './styles/cores.css';
import './styles/global.css';

aplicarMarca();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ToastProvider>
      <CartProvider>
        <CheckoutDraftProvider>
          <App />
        </CheckoutDraftProvider>
      </CartProvider>
    </ToastProvider>
  </StrictMode>,
);
