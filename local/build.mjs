import { build } from 'vite'
import { root } from './storage.mjs'
import { join } from 'node:path'
await build({
  configFile: false,
  root: join(root, 'local'),
  publicDir: join(root, 'public'),
  css: { postcss: { plugins: [] } },
  build: { outDir: join(root, 'web'), emptyOutDir: true },
})
