import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (/[\\/]node_modules[\\/]/.test(id)) {
            if (/[\\/]@supabase[\\/]/.test(id)) return 'supabase';
            if (/[\\/]html5-qrcode[\\/]/.test(id)) return 'scanner';
            if (/[\\/]epubjs[\\/]/.test(id)) return 'epub';
            if (/[\\/]papaparse[\\/]/.test(id)) return 'csv';
            if (/[\\/]qrcode[\\/]/.test(id)) return 'qr';
            if (/[\\/]lucide-react[\\/]/.test(id)) return 'icons';
            if (/[\\/](react|react-dom|scheduler|zod|fuse\.js)[\\/]/.test(id)) {
              return 'vendor';
            }
          }
          if (/[\\/]src[\\/]services[\\/]demoSeed\.ts/.test(id)) {
            return 'demo-seed';
          }
          return undefined;
        },
      },
    },
  },
  server: {
    port: 5173,
    host: true,
  },
});
