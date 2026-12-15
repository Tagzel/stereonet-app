/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Relative base so the built app works from any folder or static host.
  base: './',
  test: {
    include: ['src/**/*.test.ts'],
  },
});
