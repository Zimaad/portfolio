import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ isSsrBuild }) => ({
  plugins: [react(), tailwindcss()],
  // The server build only exists to prerender pages, so it needs no copy of /public.
  build: { copyPublicDir: !isSsrBuild },
  // These ship as browser modules that Node cannot import on its own.
  ssr: { noExternal: ['gsap', '@gsap/react', 'lenis'] },
}))
