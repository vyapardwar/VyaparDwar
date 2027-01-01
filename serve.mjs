import http from 'node:http'
import fs from 'node:fs'
const root = process.argv.includes('--emulators') ? '.local-site/' : 'dist/'
const types = {
  js: 'text/javascript',
  css: 'text/css',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  woff2: 'font/woff2',
  html: 'text/html',
}
http
  .createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost')
    const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1)
    if (
      !['HEAD', 'GET'].includes(req.method) ||
      !/^(index\.html|assets\/[\w-]+\.(css|js|webp|woff2|svg))$/.test(file) ||
      !fs.existsSync(root + file)
    ) {
      res.writeHead(404).end()
      return
    }
    res.setHeader('Content-Type', types[file.split('.').pop()])
    res.setHeader('Cache-Control', 'no-store')
    fs.createReadStream(root + file).pipe(res)
  })
  .listen(4173, '127.0.0.1', () => {
    console.log(
      root === 'dist/'
        ? 'Open http://localhost:4173 • Uses live Firebase accounts and email'
        : 'Open http://127.0.0.1:4173 • Emulator only',
    )
  })
