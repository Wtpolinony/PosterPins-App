import { build } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { mkdir, readFile, writeFile } from 'node:fs/promises'

// Самодостаточный файл для открытия через file:// без сервера и service worker.
const { output } = await build({
  configFile: false,
  plugins: [react(), tailwindcss()],
  publicDir: false,
  build: {
    write: false,
    assetsInlineLimit: Infinity,
    cssCodeSplit: false,
    rollupOptions: {
      input: 'src/App.tsx',
      output: { inlineDynamicImports: true },
    },
  },
})
const icon = 'data:image/svg+xml;base64,' + (await readFile('public/icon.svg')).toString('base64')
const js = output
  .find((asset) => asset.type === 'chunk')
  .code.replaceAll('/icon.svg', icon)
  .replace(/<\/script/gi, '<\\/script')
const css = output.find((asset) => asset.fileName.endsWith('.css')).source
await mkdir('dist-native', { recursive: true })
await writeFile(
  'dist-native/PosterPins.html',
  `<!doctype html>
<html lang="ru"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>PosterPins</title><link rel="icon" href="${icon}">
<style>${css}</style></head>
<body><div id="root"></div><script type="module">${js}</script></body></html>`,
)
