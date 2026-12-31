import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const API = process.env.VITE_API_TARGET || 'http://localhost:5000';

// Marks each build, so open tabs notice a new version (see AutoUpdate.jsx).
const BUILD = process.env.VERCEL_GIT_COMMIT_SHA || String(Date.now());
const versionFile = {
  name: 'version-file',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build: BUILD }) });
  },
};

export default defineConfig({
  define: { __BUILD__: JSON.stringify(BUILD) },
  plugins: [react(), tailwindcss(), versionFile],
  build: { chunkSizeWarningLimit: 1000 }, // three.js is one lazy chunk, loaded only for the 3D views
  server: {
    port: 5173,
    host: true, // also reachable from phones on the same Wi-Fi
    proxy: {
      '/api': API,
      '/uploads': API,
      '/socket.io': { target: API, ws: true },
    },
  },
});
