// Starts the game on this computer:  node start.mjs   then open http://localhost:5220
// Another port:  node start.mjs 8080      Another folder:  node start.mjs 8080 my-site
// A web page that loads modules and workers cannot run from a double click on index.html, it needs a small server. This is one, with no packages to install.
import http from 'node:http'
import {createGzip} from 'node:zlib'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.webp': 'image/webp', '.avif': 'image/avif', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.m4a': 'audio/mp4', '.glb': 'model/gltf-binary', '.txt': 'text/plain; charset=utf-8' }

export function serve(port = 5220, folder = 'site') {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), folder)
  const server = http.createServer((req, res) => {
    let file
    try { file = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname)) } catch { res.writeHead(400).end(); return }
    if (file !== root && !file.startsWith(root + path.sep)) { res.writeHead(403).end(); return }
    if (file.endsWith(path.sep)) file = path.join(file, 'index.html')
    fs.stat(file, (err, s) => {
      if (err || !s.isFile()) { res.writeHead(404).end('Not found'); return }
      // no-cache: the browser asks again after every change you make, so a reload always shows the newest code
      const tag = `"${s.size}-${s.mtimeMs}"`, head = { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache', ETag: tag }
      const compress = /\.(?:js|html|css|json|svg)$/.test(file) &&
        /\bgzip\b(?!\s*;\s*q=0(?:\.0*)?(?:,|$))/.test(req.headers['accept-encoding'] || '')
      head.Vary = 'Accept-Encoding'
      if (compress) {
        head['Content-Encoding'] = 'gzip'
        head.ETag = tag.slice(0,-1)+'-gzip"'
      } else head['Content-Length'] = s.size
      if (req.headers['if-none-match'] === head.ETag) { res.writeHead(304, head).end(); return }
      res.writeHead(200, head)
      if (req.method === 'HEAD') return res.end()
      const input = fs.createReadStream(file)
      if (compress) input.pipe(createGzip()).pipe(res)
      else input.pipe(res)
    })
  })
  return new Promise((ok, no) => { server.once('error', no); server.listen(port, '127.0.0.1', () => ok(server)) })
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = +process.argv[2] || 5220
  serve(port, process.argv[3] || 'site').then(
    () => console.log(`Down the Wall | Made by Pushkar. Open http://localhost:${port} in Chrome or Edge. Ctrl+C stops it.`),
    (e) => console.error(e.code === 'EADDRINUSE' ? `Port ${port} is busy. Try: node start.mjs ${port + 1}` : e.message),
  )
}
