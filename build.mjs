import fs from 'node:fs'
import { build, transform } from 'esbuild'
import { compile } from 'tailwindcss'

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
fs.writeFileSync('assets/site.css', style.code)
fs.copyFileSync(
  'node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2',
  'assets/dm.woff2',
)
fs.copyFileSync('node_modules/@fontsource-variable/dm-sans/LICENSE', 'assets/OFL.txt')
const libraries = ['react', 'react-dom', 'scheduler', 'lucide-react', 'tailwindcss']
fs.writeFileSync(
  'assets/notices.txt',
  libraries.map((n) => n + '\n' + read('node_modules/' + n + '/LICENSE')).join('\n\n'),
)
await build({
  entryPoints: ['src/main.jsx'],
  bundle: true,
  minify: true,
  jsx: 'automatic',
  format: 'iife',
  target: 'es2020',
  outfile: 'assets/site.js',
  define: { 'process.env.NODE_ENV': '"production"' },
})
console.log('Open index.html in your browser.')

// Optional single-file version. Includes all media and requires no server.
if (process.argv.includes('--portable')) {
  const uri = (file, mime) =>
    'data:' + mime + ';base64,' + fs.readFileSync('assets/' + file).toString('base64')
  const media = Object.fromEntries(
    fs
      .readdirSync('assets')
      .filter((n) => n.endsWith('.webp') || n.endsWith('.svg'))
      .map((n) => [n, uri(n, n.endsWith('.svg') ? 'image/svg+xml' : 'image/webp')]),
  )
  const css = read('assets/site.css').replace(
    'url(dm.woff2)',
    'url(' + uri('dm.woff2', 'font/woff2') + ')',
  )
  const js = (
    'window.vyaparMedia=' +
    JSON.stringify(media) +
    ';\n' +
    read('assets/site.js')
  ).replace(/<\/script/gi, '<\\/script')
  const { createHash } = await import('node:crypto')
  const hash = createHash('sha256').update(js).digest('base64')
  const html = read('index.html')
    .replace("script-src 'self' file:", "script-src 'sha256-" + hash + "'")
    .replace('href="assets/store.svg"', () => 'href="' + media['store.svg'] + '"')
    .replace('<link href="assets/site.css" rel="stylesheet">', () => '<style>' + css + '</style>')
    .replace('<script defer src="assets/site.js"></script>', '')
    .replace('</body>', () => '<script>' + js + '</script></body>')
    .replace(
      '</html>',
      () =>
        '<!--\n' +
        (read('assets/notices.txt') + '\n' + read('assets/OFL.txt')).replaceAll('--', '- -') +
        '\n-->\n</html>',
    )
  fs.writeFileSync('VyaparSetu-Preview.html', html)
}
