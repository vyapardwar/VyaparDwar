import fs from 'node:fs'
import { build, transform } from 'esbuild'
import { compile } from 'tailwindcss'

const local = process.argv.includes('--emulators')
const media = process.argv.includes('--media')
const apiPort = Number(process.env.MEDIA_API_PORT)
if (media && (!local || !Number.isInteger(apiPort) || apiPort < 1024 || apiPort > 65535))
  throw Error('The media API requires the emulator build and a valid local port.')
const mediaOrigin = media ? 'http://127.0.0.1:' + apiPort : ''
const storageOrigin = media
  ? (await import('./server/media-config.mjs')).storageConfig(process.env).endpoint
  : ''
const out = local ? '.local-site' : 'dist'
fs.rmSync(out, { recursive: true, force: true })
fs.cpSync('assets', out + '/assets', { recursive: true })
let config = null
if (!local) {
  const clientFile = fs.existsSync('firebase.web.json')
    ? 'firebase.web.json'
    : 'firebase.client.json'
  const { apiKey, authDomain, projectId, appId } = JSON.parse(
    process.env.FIREBASE_WEB_CONFIG || fs.readFileSync(clientFile, 'utf8'),
  )
  if (!apiKey || !projectId || !appId || !authDomain)
    throw Error('Provide the Firebase web app configuration.')
  config = { apiKey, authDomain, projectId, appId }
}
const read = (name) => fs.readFileSync(name, 'utf8')
const tailwind = await compile(
  read('node_modules/tailwindcss/theme.css') + '\n@tailwind utilities;',
)
const tokens = fs
  .readdirSync('src')
  .filter((n) => n.endsWith('.jsx'))
  .flatMap((n) => read('src/' + n).match(/[\w-]+/g) || [])
const style = await transform(tailwind.build(tokens) + '\n' + read('src/style.css'), {
  loader: 'css',
  minify: true,
})
fs.writeFileSync(out + '/assets/site.css', style.code)
fs.copyFileSync(
  'node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2',
  out + '/assets/dm.woff2',
)
fs.copyFileSync('node_modules/@fontsource-variable/dm-sans/LICENSE', out + '/assets/OFL.txt')
const libraries = ['react', 'react-dom', 'scheduler', 'lucide-react', 'tailwindcss']
fs.writeFileSync(
  out + '/assets/notices.txt',
  libraries.map((n) => n + '\n' + read('node_modules/' + n + '/LICENSE')).join('\n\n'),
)
await build({
  entryPoints: ['src/main.jsx'],
  bundle: true,
  minify: true,
  jsx: 'automatic',
  format: 'iife',
  target: 'es2020',
  outfile: out + '/assets/site.js',
  define: {
    __LOCAL_TEST__: JSON.stringify(local),
    __MEDIA_API__: JSON.stringify(mediaOrigin),
    __WEB_CONFIG__: JSON.stringify(config),
    'process.env.NODE_ENV': '"production"',
  },
})

const html = read('index.html')
fs.writeFileSync(
  out + '/index.html',
  local
    ? html
        .replace(
          "img-src 'self'",
          "img-src 'self'" + (media ? ' ' + mediaOrigin + ' ' + storageOrigin : ''),
        )
        .replace("media-src 'self'", "media-src 'self'" + (media ? ' ' + storageOrigin : ''))
        .replace(
          "connect-src 'self'",
          "connect-src 'self' http://127.0.0.1:9099 http://127.0.0.1:8080" +
            (media ? ' ' + mediaOrigin + ' ' + storageOrigin : ''),
        )
    : html,
)
console.log('Built ' + out + (local ? ' for local tests only.' : ' for hosting.'))
