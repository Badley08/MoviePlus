/**
 * movies.js — Catalogue & Lecteurs MoviePlus
 * Scraping dpstream.skin via proxy local (port 8888).
 * Zéro dépendance à TMDB ou API externe payante.
 */

const PROXY = 'http://127.0.0.1:8888/proxy'
const DPSTREAM = 'https://www.dpstream.skin'

// Hosts qui bloquent localhost/referer ou utilisent Adscore — skip en dev et prod
const BLOCKED_HOSTS = ['younetu', 'hqq', 'adscore']
const isBlockedHost = (name) => BLOCKED_HOSTS.some(b => name.toLowerCase().includes(b))

// Ordre de priorité des lecteurs (les plus fiables en premier)
const HOST_PRIORITY = ['uqload', 'vudeo', 'dood', 'vidoza', 'voe', 'streamwish', 'mixdrop', 'sendvid', 'streamtape']
const hostScore = (name) => {
  const n = name.toLowerCase()
  const idx = HOST_PRIORITY.findIndex(h => n.includes(h))
  return idx === -1 ? 99 : idx
}

async function fetchViaProxy(url, opts = {}) {
  const res = await fetch(`${PROXY}?url=${encodeURIComponent(url)}`, {
    signal: AbortSignal.timeout(12000),
    ...opts,
  })
  if (!res.ok) throw new Error(`Proxy ${res.status}`)
  return res.text()
}

// ── Parser les cartes de résultats dpstream.skin ─────────────────────────────

function parseDpstreamCards(html) {
  const items = []
  // Chaque carte : <a class="short-item..." href="URL"><img data-src="POSTER"><div class="short-item__title">TITRE</div>
  const cardRe = /<a[^>]+href="(https:\/\/www\.dpstream\.skin\/(\d+)-([^"]+)\.html)"[^>]*>[\s\S]*?(?:data-src|src)="([^"]+)"[\s\S]*?<div class="short-item__title[^"]*">([^<]+)<\/div>/gi
  let m
  while ((m = cardRe.exec(html)) !== null) {
    const [, pageUrl, dpId, slug, imgSrc, rawTitle] = m
    if (!dpId || !rawTitle.trim()) continue
    // Détecter série : slug contient "saison" ou page contient indicateur
    const context = html.slice(Math.max(0, m.index - 50), m.index + 600)
    const isTv = /saison|s\d+e\d+|series/i.test(slug) || /short-item__season/i.test(context)
    const poster = imgSrc.startsWith('http') ? imgSrc : `${DPSTREAM}${imgSrc}`
    const title = rawTitle.trim()
      .replace(/&#039;/g, "'")
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
    items.push({
      id: `dpstream_${dpId}`,
      dpstreamId: dpId,
      dpstreamSlug: slug,
      dpstreamUrl: pageUrl,
      mediaType: isTv ? 'tv' : 'movie',
      type: isTv ? 'Série' : 'Film',
      title,
      poster,
      backdrop: poster,
      synopsis: '',
      lang: 'VF / VOSTFR',
      year: '',
      rating: '',
    })
  }
  return items
}

/**
 * searchSites — Recherche sur dpstream.skin (scraping HTML via proxy local)
 */
export async function searchSites(query, filter = 'all', page = 1) {
  const q = String(query || '').trim()
  if (!q) return { items: [], page: 1, totalPages: 1 }

  try {
    const offset = (page - 1) * 25
    const url = `${DPSTREAM}/index.php?do=search&subaction=search&story=${encodeURIComponent(q)}&from_news=${offset}`
    const html = await fetchViaProxy(url)
    let items = parseDpstreamCards(html)

    if (filter === 'films') items = items.filter(i => i.mediaType === 'movie')
    else if (filter === 'series') items = items.filter(i => i.mediaType === 'tv')

    return {
      items,
      page,
      totalPages: items.length >= 20 ? page + 1 : page,
    }
  } catch {
    return { items: [], page: 1, totalPages: 1 }
  }
}

/**
 * fetchDpstreamPlayerList — Récupère la liste des lecteurs depuis la page d'un film/série dpstream.
 * Retourne un tableau de { label, dpId, hostname } à passer à fetchDpstreamEmbedUrl.
 */
export async function fetchDpstreamPlayerList(dpstreamUrl) {
  const html = await fetchViaProxy(dpstreamUrl)
  const players = []

  // Lecteur HD natif (class="nopls") — data-plink statique
  // skip nopls car hqq.to bloque localhost via Adscore

  // Lecteurs hébergés (class="nopl") — dood, uqload, vudeo, etc.
  const noplRe = /<li[^>]+class="nopl[^"]*"[^>]*data-id="(\d+)"[^>]*data-name="([^"]+)"[^>]*>/gi
  let m
  while ((m = noplRe.exec(html)) !== null) {
    const hostname = m[2]
    if (isBlockedHost(hostname)) continue          // skip younetu, hqq, adscore
    const label = hostname.replace(/stream|player/i, '').trim().toUpperCase() || hostname
    players.push({ label, dpId: m[1], hostname, endpoint: 'hosted' })
  }

  // Trier par priorité (uqload > vudeo > dood > ...)
  players.sort((a, b) => hostScore(a.hostname) - hostScore(b.hostname))

  return players
}

/**
 * fetchDpstreamEmbedUrl — Récupère l'URL d'embed pour un lecteur dpstream.
 * Pour les films : POST /engine/ajax/getxfield.php avec {mod:xfield_ajax, id, name}
 */
export async function fetchDpstreamEmbedUrl(dpId, hostname) {
  const endpoint = `${DPSTREAM}/engine/ajax/getxfield.php`
  const fd = new FormData()
  fd.append('mod', 'xfield_ajax')
  fd.append('id', String(dpId))
  fd.append('name', hostname)

  const res = await fetch(`${PROXY}?url=${encodeURIComponent(endpoint)}`, {
    method: 'POST',
    body: fd,
    signal: AbortSignal.timeout(10000),
  })
  if (!res.ok) return null
  const text = (await res.text()).trim()
  // La réponse est l'URL brute de l'iframe ou vide
  return text.startsWith('http') ? text : null
}

/**
 * buildDpstreamStreams — Construit la liste de streams pour un item dpstream.
 * Charge la page, récupère tous les lecteurs, puis leurs URLs d'embed.
 */
export async function buildDpstreamStreams(dpstreamUrl) {
  try {
    const players = await fetchDpstreamPlayerList(dpstreamUrl)
    if (!players.length) return []

    const streams = []
    for (const p of players) {
      try {
        const url = await fetchDpstreamEmbedUrl(p.dpId, p.hostname)
        if (url) {
          streams.push({ label: p.label, type: 'iframe', url })
        }
      } catch {
        // Lecteur indisponible, on skip
      }
    }
    return streams
  } catch {
    return []
  }
}

/**
 * buildStreams — Génère les URLs embed pour un film/série via TMDB ID (fallback).
 * N'est utilisé que si l'item possède un tmdbId (non-dpstream).
 */
export function buildStreams(tmdbId, mediaType = 'movie', season = 1, episode = 1) {
  if (!tmdbId) return []
  const vidlinkParams =
    'primaryColor=60A5FA&secondaryColor=7DD3FC&iconColor=F8FAFC&icons=default&player=default&title=true&poster=true&autoplay=true&nextbutton=false'

  if (mediaType === 'tv') {
    return [
      { label: 'VidSrc', type: 'iframe', url: `https://vidsrc.cc/v2/embed/tv/${tmdbId}/${season}/${episode}` },
      { label: 'Embed SU', type: 'iframe', url: `https://embed.su/embed/tv/${tmdbId}/${season}/${episode}` },
      { label: '2Embed', type: 'iframe', url: `https://www.2embed.cc/embedtv/${tmdbId}&s=${season}&e=${episode}` },
      { label: 'VidLink Pro', type: 'iframe', url: `https://vidlink.pro/tv/${tmdbId}/${season}/${episode}?${vidlinkParams}` },
    ]
  }
  return [
    { label: 'VidSrc', type: 'iframe', url: `https://vidsrc.cc/v2/embed/movie/${tmdbId}` },
    { label: 'Embed SU', type: 'iframe', url: `https://embed.su/embed/movie/${tmdbId}` },
    { label: '2Embed', type: 'iframe', url: `https://www.2embed.cc/embed/${tmdbId}` },
    { label: 'VidLink Pro', type: 'iframe', url: `https://vidlink.pro/movie/${tmdbId}?${vidlinkParams}` },
  ]
}
