import { settings as readSettings } from './settings.mjs'
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { join, extname } from 'node:path'
import { readFileSync, existsSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { storage, root } from './storage.mjs'
import { auth } from './auth.mjs'
import { api } from '../server/api.mjs'

export function localApp(dir, origin, settings = {}) {
  const db = storage(dir)
  const config = {
    ...db,
    origin,
    secure: origin.startsWith('https://'),
    GOOGLE_CLIENT_ID: settings.GOOGLE_CLIENT_ID,
    MAIL_READY: !!(settings.RESEND_API_KEY && settings.MAIL_FROM),
    MAIL_FROM: settings.MAIL_FROM,
    RESEND_API_KEY: settings.RESEND_API_KEY,
    TGO_EF_TOKEN: settings.TGO_EF_TOKEN,
  }
  const login = auth(db.sql, dir, config)
  const serve = async (req) => {
    const url = new URL(req.url)
    if (url.origin !== origin) return new Response('Invalid host', { status: 403 })
    if (url.pathname.startsWith('/api/auth/')) return login.handle(req)
    if (url.pathname.startsWith('/api/')) return api(req, config, login.session(req), 'local')
    const file = ['/', '/how-it-works'].includes(url.pathname) ? '/index.html' : url.pathname
    if (!/^\/(?:[\w.-]+\/)*[\w.-]+$/.test(file) || file.includes('..'))
      return new Response('Not found', { status: 404 })
    const path = join(root, 'web', file)
    if (!existsSync(path) || !statSync(path).isFile()) return new Response('Not found', { status: 404 })
    const mime = {
      '.js': 'text/javascript',
      '.css': 'text/css',
      '.html': 'text/html',
      '.webp': 'image/webp',
      '.png': 'image/png',
      '.woff2': 'font/woff2',
      '.txt': 'text/plain',
    }
    return new Response(readFileSync(path), {
      headers: {
        'Content-Type': (mime[extname(path)] || 'application/octet-stream') + '; charset=utf-8',
        'Referrer-Policy': config.secure ? 'strict-origin-when-cross-origin' : 'no-referrer-when-downgrade',
        'X-Frame-Options': 'SAMEORIGIN',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  }
  return { serve, close: () => db.sql.close(), db }
}
if (fileURLToPath(import.meta.url) === process.argv[1]) {
  const { host, port, origin } = readSettings(process.env)
  const expectedHost = new URL(origin).host
  if (!existsSync(join(root, 'web', 'index.html'))) throw Error('Run npm ci and npm run build first.')
  const app = localApp(join(root, 'runtime'), origin, process.env)
  const server = createServer(async (req, res) => {
    try {
      if (req.headers.host?.toLowerCase() !== expectedHost) {
        res.writeHead(403)
        return res.end()
      }
      const r = await app.serve(
        new Request(new URL(req.url, origin), {
          method: req.method,
          headers: req.headers,
          ...(['GET', 'HEAD'].includes(req.method) ? {} : { body: req, duplex: 'half' }),
        }),
      )
      res.writeHead(r.status, Object.fromEntries(r.headers))
      res.end(Buffer.from(await r.arrayBuffer()))
    } catch {
      res.writeHead(500)
      res.end('Request failed')
    }
  })
  server.on('error', (error) => {
    console.error(error.code === 'EADDRINUSE' ? 'Port in use. Close the running server or set PORT in .env.' : error.message)
    app.close()
    process.exitCode = 1
  })
  server.listen(port, host, () => {
    console.log('CarbonLens  ' + origin + '/\nCtrl+C to stop')
    if (process.platform === 'win32' && process.argv.includes('--open') && origin.startsWith('http://127.0.0.1')) {
      const win = spawn('explorer.exe', [origin + '/'], { stdio: 'ignore', windowsHide: true })
      win.on('error', () => console.log('Open the address above in your browser.'))
      win.unref()
    }
  })
  for (const sig of ['SIGINT', 'SIGTERM']) process.once(sig, () => server.close(() => app.close()))
}
