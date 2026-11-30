/**
 * movies.js — Service catalogue & lecteurs MoviePlus
 * Basé sur TMDB API + sources embed fiables (testées navigateur)
 */

const TMDB_BASE = 'https://api.themoviedb.org/3'
const TMDB_KEY = import.meta.env.VITE_TMDB_API_KEY
const TMDB_IMG_W500 = 'https://image.tmdb.org/t/p/w500'
const TMDB_IMG_W780 = 'https://image.tmdb.org/t/p/w780'

const GENRE_MAP = {
  action: 28,
  scifi: 878,
  drame: 18,
  comedie: 35,
  thriller: 53,
}

function mapTmdbItem(raw, forcedMediaType = null) {
  const mediaType = forcedMediaType || raw.media_type || (raw.first_air_date ? 'tv' : 'movie')
  const title = raw.title || raw.name || 'Sans titre'
  const date = raw.release_date || raw.first_air_date || ''
  return {
    id: `tmdb_${mediaType}_${raw.id}`,
    tmdbId: raw.id,
    mediaType,
    type: mediaType === 'tv' ? 'Série' : 'Film',
    title,
    year: date ? date.slice(0, 4) : '',
    rating: raw.vote_average ? Number(raw.vote_average).toFixed(1) : '',
    poster: raw.poster_path ? `${TMDB_IMG_W500}${raw.poster_path}` : '',
    backdrop: raw.backdrop_path ? `${TMDB_IMG_W780}${raw.backdrop_path}` : '',
    synopsis: raw.overview || '',
    lang: raw.original_language === 'fr' ? 'VF' : 'VF / VOSTFR',
  }
}

async function tmdbFetch(path, params = {}) {
  if (!TMDB_KEY) throw new Error('Configure VITE_TMDB_API_KEY dans .env.local pour utiliser le catalogue.')
  const url = new URL(`${TMDB_BASE}${path}`)
  url.searchParams.set('api_key', TMDB_KEY)
  url.searchParams.set('language', 'fr-FR')
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v))
  })
  const res = await fetch(url.toString())
  if (!res.ok) throw new Error(`TMDB HTTP ${res.status}`)
  return res.json()
}

export async function fetchTrending(page = 1, category = 'all') {
  let data
  if (category === 'all' || category === 'vf') {
    data = await tmdbFetch('/trending/all/day', { page })
  } else if (GENRE_MAP[category]) {
    data = await tmdbFetch('/discover/movie', {
      page,
      with_genres: GENRE_MAP[category],
      sort_by: 'popularity.desc',
    })
  } else {
    data = await tmdbFetch('/movie/popular', { page })
  }

  const results = (data.results || [])
    .filter(r => r.media_type !== 'person' && (r.poster_path || r.backdrop_path))
    .map(r => mapTmdbItem(r, GENRE_MAP[category] ? 'movie' : null))

  return {
    items: results,
    page: data.page || page,
    totalPages: Math.min(data.total_pages || 1, 20),
  }
}

export async function searchCatalog(query, filter = 'all', page = 1) {
  const q = String(query || '').trim()
  if (!q) return { items: [], page: 1, totalPages: 1 }

  let path = '/search/multi'
  let forcedType = null
  if (filter === 'films') {
    path = '/search/movie'
    forcedType = 'movie'
  } else if (filter === 'series') {
    path = '/search/tv'
    forcedType = 'tv'
  }

  const data = await tmdbFetch(path, { query: q, page, include_adult: false })
  const items = (data.results || [])
    .filter(r => r.media_type !== 'person')
    .map(r => mapTmdbItem(r, forcedType))

  return {
    items,
    page: data.page || page,
    totalPages: Math.min(data.total_pages || 1, 10),
  }
}

export async function fetchDetail(item) {
  if (!item?.tmdbId) return item
  const mediaType = item.mediaType === 'tv' ? 'tv' : 'movie'
  const data = await tmdbFetch(`/${mediaType}/${item.tmdbId}`)

  const genres = (data.genres || []).map(g => g.name)
  const duration = data.runtime ? `${data.runtime} min` : ''

  let seasons = []
  if (mediaType === 'tv') {
    const validSeasons = (data.seasons || []).filter(s => s.season_number > 0)
    seasons = validSeasons.map(s => ({
      seasonNumber: s.season_number,
      name: s.name || `Saison ${s.season_number}`,
      episodeCount: s.episode_count || 1,
      episodes: Array.from({ length: Math.min(s.episode_count || 1, 50) }, (_, idx) => ({
        episodeNumber: idx + 1,
        title: `Épisode ${idx + 1}`,
        streams: buildStreams(item.tmdbId, 'tv', s.season_number, idx + 1),
      })),
    }))
  } else {
    seasons = [{
      seasonNumber: 1,
      name: 'Film complet',
      episodes: [{
        episodeNumber: 1,
        title: data.title || item.title,
        duration,
        streams: buildStreams(item.tmdbId, 'movie', 1, 1),
      }],
    }]
  }

  return {
    ...item,
    title: data.title || data.name || item.title,
    synopsis: data.overview || item.synopsis,
    rating: data.vote_average ? Number(data.vote_average).toFixed(1) : item.rating,
    genres,
    duration,
    seasons,
  }
}

/**
 * buildStreams — Sources embed compatibles sandbox strict (zéro popup, zéro redirection)
 *
 * Vérifiées sur dpstream.today + tests HTTP :
 *  1. vidlink.pro — utilisé par dpstream.today, personnalisable, sandboxBlock: false
 *  2. vidfast.pro — rapide, sandboxBlock: false
 *  3. vidsrc.me   — stable, sandboxBlock: false
 *  4. vidsrc.io   — fallback
 */
export function buildStreams(tmdbId, mediaType = 'movie', season = 1, episode = 1) {
  if (!tmdbId) return []

  const vidlinkParams =
    'primaryColor=60A5FA&secondaryColor=7DD3FC&iconColor=F8FAFC&icons=default&player=default&title=true&poster=true&autoplay=true&nextbutton=false'

  if (mediaType === 'tv') {
    return [
      {
        label: 'VidLink Pro (HD)',
        type: 'iframe',
        url: `https://vidlink.pro/tv/${tmdbId}/${season}/${episode}?${vidlinkParams}`,
      },
      {
        label: 'VidFast Pro',
        type: 'iframe',
        url: `https://vidfast.pro/tv/${tmdbId}/${season}/${episode}?autoPlay=true`,
      },
      {
        label: 'VidSrc ME',
        type: 'iframe',
        url: `https://vidsrc.me/embed/tv?tmdb=${tmdbId}&season=${season}&episode=${episode}`,
      },
      {
        label: 'VidSrc IO',
        type: 'iframe',
        url: `https://vidsrc.io/embed/tv?tmdb=${tmdbId}&season=${season}&episode=${episode}`,
      },
    ]
  }

  // Movie
  return [
    {
      label: 'VidLink Pro (HD)',
      type: 'iframe',
      url: `https://vidlink.pro/movie/${tmdbId}?${vidlinkParams}`,
    },
    {
      label: 'VidFast Pro',
      type: 'iframe',
      url: `https://vidfast.pro/movie/${tmdbId}?autoPlay=true`,
    },
    {
      label: 'VidSrc ME',
      type: 'iframe',
      url: `https://vidsrc.me/embed/movie?tmdb=${tmdbId}`,
    },
    {
      label: 'VidSrc IO',
      type: 'iframe',
      url: `https://vidsrc.io/embed/movie?tmdb=${tmdbId}`,
    },
  ]
}
