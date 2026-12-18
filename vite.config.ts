import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { graphFilePlugin } from './server/graphPlugin.ts';

export default defineConfig({
  plugins: [react(), tailwindcss(), graphFilePlugin()],
  server: { port: 5173 },
  build: { chunkSizeWarningLimit: 1200 },
});
