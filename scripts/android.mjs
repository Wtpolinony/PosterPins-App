import { existsSync, cpSync, readdirSync, copyFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { run } from '@tauri-apps/cli'

// Папку Android можно восстановить из чистого клона на Windows, Linux и macOS.
const cap = (...args) =>
  execFileSync(process.execPath, ['node_modules/@capacitor/cli/bin/capacitor', ...args], {
    stdio: 'inherit',
  })
if (!existsSync('android')) cap('add', 'android')
const resources = 'android/app/src/main/res'
await run(['icon', 'public/icon.svg', '-o', 'dist-native/icons'])
cpSync('dist-native/icons/android', resources, { recursive: true })
for (const name of readdirSync(resources)) {
  const splash = resources + '/' + name + '/splash.png'
  if (name.startsWith('drawable') && existsSync(splash)) copyFileSync('public/icon-512.png', splash)
}
cap('sync', 'android')
