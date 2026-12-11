import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import marca from './src/marca/marca.json' with { type: 'json' };

const page = (p: string) => fileURLToPath(new URL(p, import.meta.url));

// O título da página vem da marca (RN94); o index.html só tem o lugar dele.
const tituloDaMarca: Plugin = {
  name: 'titulo-da-marca',
  transformIndexHtml: (html) => html.replaceAll('%TITULO_DA_MARCA%', marca.titulo),
};

export default defineConfig({
  plugins: [react(), tituloDaMarca],
  build: {
    rollupOptions: {
      // Duas páginas: o site do cliente e o painel (/painel/).
      input: { site: page('index.html'), painel: page('painel/index.html') },
    },
  },
  server: {
    // Em desenvolvimento, as chamadas /api vão para o servidor Express.
    proxy: { '/api': 'http://localhost:3000' },
  },
});
