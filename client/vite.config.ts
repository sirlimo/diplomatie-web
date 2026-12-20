import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // deux pages : le jeu et le banc d'essai du négociateur en carton (ouvert en pop-up)
  build: { rollupOptions: { input: { main: 'index.html', carton: 'carton.html' } } },
  // version affichée en bas de l'écran (commit fourni par Render, sinon « dev »)
  define: { __BUILD__: JSON.stringify((process.env.RENDER_GIT_COMMIT ?? 'dev').slice(0, 7)) },
  server: {
    port: 5173,
    proxy: {
      '/auth': 'http://localhost:3001',
      '/socket.io': { target: 'http://localhost:3001', ws: true },
    },
  },
});
