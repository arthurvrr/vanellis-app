import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// O painel tem o próprio tema, neutro (RF77, RN87): não carrega o CSS do site.
import './tema.css';
import { PainelApp } from './PainelApp';
import './painel.css';
import { acompanharAparelho, aplicarModo } from './tema';

aplicarModo();
acompanharAparelho();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PainelApp />
  </StrictMode>,
);
