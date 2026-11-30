// Proxy CORS local pour MoviePlus (Node 18+, aucune dépendance)
// Lancer : node proxy.js
// Écoute sur 127.0.0.1:8888 (/proxy?url=...) et 127.0.0.1:8787 (/raw?url=...)

import http from 'node:http'

const ALLOWED_HOSTS = [
  'www.dpstream.skin',
  'dpstream.skin',
  'hqq.to',
  'vudeo.co',
  'vido.lol',
  'frenchstream.tech',
  'dpstream.today',
  'dpstream.fyi',
  'api.dpstream.fyi',
  'proxiesembed.dpstream.fyi',
  'dpstreami.cam',
  'cdn.dpstreami.cam',
  'frembed.top',
  'frembed.cfd',
  'api.frembed.cfd',
  'player.vidplus.to',
  'vidplus.to',
  'vidking.net',
  'www.vidking.net',
  'vidlink.pro',
  'vidfast.pro',
  'vidsrc.me',
  'vidsrc.su',
  'vidsrc.io',
  'vidsrc.cc',       // scraping recherche
  'vidsrc.xyz',
  'embed.su',
  'www.2embed.cc',
  '2embed.cc',
  'multiembed.mov',
  'autoembed.co',
  'api.autoembed.co',
  'embedseek.com',
  'dpstream1.embedseek.com',
  'uqload.to',
  'uqload.vc',
  'uqload.io',
  'voe.sx',
  'sibnet.ru',
  'video.sibnet.ru',
  'streamwish.to',
  'streamwish.com',
  'filelions.com',
  'filelions.to',
  'doodstream.com',
  'dood.to',
  'mixdrop.co',
  'mixdrop.to',
  'vidmoly.to',
  'vidmoly.net',
  'vmnow.online',
  'vmpx.online',
  'sendvid.com',
  'streamtape.com',
  'image.tmdb.org',  // posters depuis vidsrc results
]

const RETRIES = 2
const TIMEOUT_MS = 15000

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Expose-Headers': '*',
}

const sleep = ms => new Promise(r => setTimeout(r, ms))

const hostAllowed = hostname =>
  ALLOWED_HOSTS.some(h => hostname === h || hostname.endsWith('.' + h))

async function fetchWithRetry(href, options) {
  let lastErr
  for (let i = 0; i <= RETRIES; i++) {
    try {
      const r = await fetch(href, {
        ...options,
        redirect: 'follow',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      })
      if (r.status >= 500 && i < RETRIES) {
        await sleep(400 * (i + 1))
        continue
      }
      return r
    } catch (e) {
      lastErr = e
      await sleep(400 * (i + 1))
    }
  }
  throw lastErr
}

function readReqBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    req.on('data', c => chunks.push(c))
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', reject)
  })
}

function rewriteM3u8(text, baseUrl, proxyBase, referer) {
  const prox = u => {
    const abs = new URL(u, baseUrl).href
    return `${proxyBase}?url=${encodeURIComponent(abs)}&referer=${encodeURIComponent(referer)}`
  }
  return text
    .split(/\r?\n/)
    .map(line => {
      const l = line.trim()
      if (!l) return line
      if (l.startsWith('#')) {
        return line.replace(/URI="([^"]+)"/g, (_, u) => `URI="${prox(u)}"`)
      }
      return prox(l)
    })
    .join('\n')
}

async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, CORS)
    return res.end()
  }

  const reqUrl = new URL(req.url, 'http://localhost')
  if (reqUrl.pathname !== '/proxy' && reqUrl.pathname !== '/raw') {
    res.writeHead(404, CORS)
    return res.end('Not found')
  }

  const target = reqUrl.searchParams.get('url')
  let parsed
  try {
    parsed = new URL(target)
  } catch {
    res.writeHead(400, CORS)
    return res.end('URL invalide')
  }

  if (!hostAllowed(parsed.hostname)) {
    res.writeHead(403, CORS)
    return res.end('Hôte non autorisé : ' + parsed.hostname)
  }

  const referer = reqUrl.searchParams.get('referer') || parsed.origin + '/'
  const headers = {
    'User-Agent': UA,
    Referer: referer,
    Origin: parsed.origin,
    Accept: '*/*',
    'Accept-Language': 'fr-FR,fr;q=0.9',
  }
  if (req.headers.range) headers.Range = req.headers.range
  if (req.headers['content-type']) headers['Content-Type'] = req.headers['content-type']

  try {
    const fetchOpts = { method: req.method, headers }
    if (req.method === 'POST') {
      fetchOpts.body = await readReqBody(req)
    }
    const upstream = await fetchWithRetry(parsed.href, fetchOpts)
    let body = Buffer.from(await upstream.arrayBuffer())
    let contentType = upstream.headers.get('content-type') || 'text/html; charset=utf-8'

    const isM3u8 =
      /mpegurl/i.test(contentType) ||
      /\.m3u8(\?|$)/i.test(parsed.pathname + parsed.search) ||
      (body.length < 2_000_000 && body.subarray(0, 7).toString() === '#EXTM3U')

    if (isM3u8 && upstream.ok) {
      const proxyBase = `http://${req.headers.host}${reqUrl.pathname}`
      body = Buffer.from(
        rewriteM3u8(body.toString('utf8'), upstream.url || parsed.href, proxyBase, referer)
      )
      contentType = 'application/vnd.apple.mpegurl'
    }

    const out = { ...CORS, 'Content-Type': contentType, 'Content-Length': body.length }
    const cr = upstream.headers.get('content-range')
    if (cr) out['Content-Range'] = cr
    res.writeHead(upstream.status, out)
    res.end(body)
  } catch (e) {
    res.writeHead(502, { ...CORS, 'Content-Type': 'text/plain; charset=utf-8' })
    res.end('Erreur proxy : ' + e.message)
  }
}

for (const port of [8888, 8787]) {
  http.createServer(handler).listen(port, '127.0.0.1', () => {
    console.log(`[MoviePlus Proxy] Prêt sur http://127.0.0.1:${port}`)
  })
}
