import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: '/stripe-device-software-free/',
  build: {
    outDir: 'dist',
    emptyOutDir: true
  }
});
