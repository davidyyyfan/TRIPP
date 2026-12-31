import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
process.chdir(path.dirname(fileURLToPath(import.meta.url)))
const require = createRequire(import.meta.url)
const esbuild = require('esbuild')
const read = (p) => fs.readFileSync(p, 'utf8')
const uri = (p, type) => 'data:' + type + ';base64,' + fs.readFileSync(p).toString('base64')
const mark = uri('mark.svg', 'image/svg+xml')
let licenses = read('icons-license.txt')
for (const pkg of [
  'peerjs',
  'peerjs-js-binarypack',
  'eventemitter3',
  'webrtc-adapter',
  'sdp',
  '@msgpack/msgpack',
]) {
  let dir = path.dirname(require.resolve(pkg))
  while (!fs.existsSync(path.join(dir, 'package.json')) && path.dirname(dir) !== dir) dir = path.dirname(dir)
  const license = fs.readdirSync(dir).find((n) => /^licen[sc]e(\.(md|txt))?$/i.test(n))
  if (!license) throw Error('License missing for ' + pkg)
  licenses += '\n\n' + pkg + '\n\n' + read(path.join(dir, license))
}
const images = Object.fromEntries(
  fs
    .readdirSync('images')
    .filter((name) => /\.jpg$/.test(name))
    .map((n) => [n.slice(0, -4), uri('images/' + n, 'image/jpeg')]),
)
const bundled = await esbuild.build({
  entryPoints: ['app.js'],
  bundle: true,
  platform: 'browser',
  format: 'iife',
  target: 'es2022',
  legalComments: 'inline',
  write: false,
  nodePaths: [path.dirname(path.dirname(require.resolve('esbuild/package.json')))],
  plugins: [
    {
      name: 'assets',
      setup(b) {
        b.onResolve({ filter: /^\.\/assets\.js$/ }, () => ({ path: 'assets', namespace: 'inlined' }))
        b.onLoad({ filter: /.*/, namespace: 'inlined' }, () => ({
          contents:
            'export const mark=' +
            JSON.stringify(mark) +
            ',images=' +
            JSON.stringify(images) +
            ',licenses=' +
            JSON.stringify(licenses),
        }))
      },
    },
  ],
})
const css = ['app', 'map', 'live', 'plan', 'fresh', 'small', 'avatar', 'connect']
  .map((n) => read(n + '.css'))
  .join('\n')
  .replace('/images/hero.jpg', images.hero)
const script = bundled.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')
const html = read('shell.html')
  .replace('/mark.svg', mark)
  .replace(/<link rel="stylesheet".+/, () => '<style>\n' + css + '\n</style>')
  .replace(/<script type="module".+/, () => '<script>\n' + script + '\n</script>')
if (/chatgpt|openai\.com|\/api\/trips|signin-with-/i.test(html)) throw Error('Unexpected external service')
fs.writeFileSync('index.html', html)
console.log('Generated index.html', Buffer.byteLength(html), 'bytes.')

