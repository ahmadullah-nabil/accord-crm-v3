import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'

// step115b: `vite --mode design` (npm run design:serve) swaps the Supabase client for an in-memory fake
// so the REAL screens render with fixture data and no sign-in. Production builds never use this mode.
const fakeClient = path.resolve('src/dev/design/fakeSupabase.js')
const designClient = (mode) => ({
  name: 'accord-design-client',
  enforce: 'pre',
  resolveId(source, importer) {
    if (mode !== 'design' || !importer) return null
    if (/lib[\/]supabaseClient\.js$/.test(source)) return fakeClient
    return null
  },
})

export default defineConfig(({ mode }) => ({
  plugins: [designClient(mode), react()],
  resolve: {
    alias: {
      '@': '/src',
    },
  },
}))
