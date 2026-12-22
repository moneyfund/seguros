import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  define: { 'import.meta.env.VITE_ACOS_PREVIEW': JSON.stringify(process.env.VERCEL_ENV === 'preview' || process.env.NODE_ENV === 'development' ? 'true' : 'false') },
  build: { target: 'es2020' }
});
