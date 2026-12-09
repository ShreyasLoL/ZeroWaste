import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  optimizeDeps: {
    exclude: ['onnxruntime-web'],
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom', 'react-router-dom', 'zustand'],
          'vendor-supabase': ['@supabase/supabase-js'],
          'vendor-ui': ['@base-ui/react', 'sonner', 'lucide-react', '@number-flow/react', 'motion'],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
  },
});
