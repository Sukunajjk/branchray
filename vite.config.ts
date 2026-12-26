import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

export default defineConfig({
  base: './',
  // php-parser uses this constant to choose the PHP integer width in its lexer.
  define: { 'process.arch': JSON.stringify('x64') },
  plugins: [react(), viteSingleFile()],
  worker: { format: 'iife' },
  build: { target: 'es2022', reportCompressedSize: false },
})
