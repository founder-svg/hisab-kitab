import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Using relative base './' so the app works identically on:
// 1. GitHub Pages project URL (https://founder-svg.github.io/hisab-kitab/)
// 2. Custom Domain (https://yourdomain.com/)
// 3. Capacitor / Android APK / Windows Desktop / Localhost
export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
