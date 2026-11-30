<script setup>
import { ref, computed, watch, onMounted, onUnmounted, nextTick } from 'vue'
import { useMoviePlusStore } from '../stores/movieplus.js'
import Hls from 'hls.js'
import Plyr from 'plyr'
import shaka from 'shaka-player'
import videojs from 'video.js'
import 'plyr/dist/plyr.css'
import 'video.js/dist/video-js.css'

const props = defineProps({
  payload: { type: Object, required: true },
})
const emit = defineEmits(['back'])

const store = useMoviePlusStore()
const videoEl = ref(null)

// Proxy activé par défaut (comme demandé)
const useProxy = ref(true)

// États du lecteur customisé
const isPlaying = ref(false)
const currentTime = ref(0)
const duration = ref(0)
const playbackRate = ref(1)
const videoFit = ref('contain')
const isCinema = ref(false)
const isLocked = ref(false)
const showControls = ref(true)
const activeSourceIdx = ref(0)
const currentEpIdx = ref(props.payload.episodeIndex || 0)
const hasVerifiedPlayback = ref(false)

let hlsInstance = null
let shakaInstance = null
let plyrInstance = null
let videojsInstance = null
let hideTimer = null
let saveInterval = null
let iframeWatchTimer = null
let lastSavedSeconds = -1
let lastSyncedItemKey = ''

const log = (...a) => console.log('%c[MoviePlus]', 'color:#7DD3FC;font-weight:700', ...a)

const item = computed(() => props.payload.item || {})
const episodes = computed(() => props.payload.episodes || [])
const currentEpisode = computed(
  () => episodes.value[currentEpIdx.value] || props.payload.episode || { title: item.value.title }
)

const streams = computed(() => currentEpisode.value.streams || item.value.streams || [])
const currentStream = computed(() => streams.value[activeSourceIdx.value] || null)

const isIframe = computed(() => {
  const s = currentStream.value
  if (!s) return false
  if (/\.(m3u8|mpd|mp4|webm)(\?|$)/i.test(s.url)) return false
  return s.type === 'iframe'
})

const resolvedUrl = computed(() => {
  const s = currentStream.value
  if (!s?.url) return ''
  // Pour les flux directs (.m3u8/.mpd/.mp4), on passe par le proxy local quand activé
  if (useProxy.value && !isIframe.value) {
    return `http://127.0.0.1:8888/proxy?url=${encodeURIComponent(s.url)}`
  }
  return s.url
})

const progressPercent = computed(() => {
  if (!duration.value) return 0
  return Math.min(100, Math.round((currentTime.value / duration.value) * 100))
})

function formatTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '0:00'
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

async function destroyEngines() {
  if (hlsInstance) {
    try { hlsInstance.destroy() } catch {}
    hlsInstance = null
  }
  if (shakaInstance) {
    try { await shakaInstance.destroy() } catch {}
    shakaInstance = null
  }
  if (plyrInstance) {
    try { plyrInstance.destroy() } catch {}
    plyrInstance = null
  }
  if (videojsInstance) {
    try { videojsInstance.dispose() } catch {}
    videojsInstance = null
  }
}

/**
 * Sélection automatique du meilleur moteur (Shaka -> HLS.js -> Plyr / Video.js)
 */
async function initAutoVideoEngine() {
  if (isIframe.value || !resolvedUrl.value) return
  await nextTick()
  const el = videoEl.value
  if (!el) return

  await destroyEngines()
  const url = resolvedUrl.value

  // 1. Flux DASH ou HLS via Shaka Player
  try {
    shaka.polyfill.installAll()
    if (shaka.Player.isBrowserSupported() && /\.(m3u8|mpd)/i.test(url)) {
      shakaInstance = new shaka.Player()
      await shakaInstance.attach(el)
      shakaInstance.configure({
        streaming: { bufferingGoal: 30, rebufferingGoal: 2, bufferBehind: 30 },
      })
      await shakaInstance.load(url)
      return
    }
  } catch {
    await destroyEngines()
  }

  // 2. Fallback HLS.js si .m3u8
  if (/\.m3u8/i.test(url) && Hls.isSupported()) {
    hlsInstance = new Hls({ maxBufferLength: 30, maxMaxBufferLength: 60 })
    hlsInstance.loadSource(url)
    hlsInstance.attachMedia(el)
    return
  }

  // 3. Fallback Plyr / Video.js sur MP4/WebM
  try {
    el.src = url
    plyrInstance = new Plyr(el, {
      controls: ['play-large', 'play', 'progress', 'current-time', 'mute', 'volume', 'fullscreen'],
    })
  } catch {
    videojsInstance = videojs(el, { controls: true, preload: 'auto' })
    videojsInstance.src({ src: url })
  }
}

function resetControlsTimer() {
  clearTimeout(hideTimer)
  showControls.value = true
  if (isPlaying.value) {
    hideTimer = setTimeout(() => {
      showControls.value = false
    }, 3200)
  }
}

function togglePlay() {
  if (isLocked.value || !videoEl.value) return
  if (videoEl.value.paused) {
    videoEl.value.play().catch(() => {})
  } else {
    videoEl.value.pause()
  }
  resetControlsTimer()
}

function seekBy(seconds) {
  if (isLocked.value || !videoEl.value) return
  const target = Math.max(0, Math.min(duration.value || 0, videoEl.value.currentTime + seconds))
  videoEl.value.currentTime = target
  currentTime.value = target
  resetControlsTimer()
}

function onSeekBarClick(e) {
  if (isLocked.value || !videoEl.value || !duration.value) return
  const rect = e.currentTarget.getBoundingClientRect()
  const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
  videoEl.value.currentTime = ratio * duration.value
  currentTime.value = videoEl.value.currentTime
  resetControlsTimer()
}

function cycleSpeed() {
  const speeds = [0.75, 1, 1.25, 1.5, 2]
  const next = speeds[(speeds.indexOf(playbackRate.value) + 1) % speeds.length]
  playbackRate.value = next
  if (videoEl.value) videoEl.value.playbackRate = next
  store.showToast(`Vitesse : ${next}x`)
  resetControlsTimer()
}

function toggleFit() {
  videoFit.value = videoFit.value === 'contain' ? 'cover' : 'contain'
  store.showToast(videoFit.value === 'cover' ? 'Format : Remplir' : 'Format : Original')
  resetControlsTimer()
}

function toggleCinema() {
  isCinema.value = !isCinema.value
  resetControlsTimer()
}

function saveProgressNow(force = false) {
  if (!item.value?.title) return
  if (!hasVerifiedPlayback.value && !force) return

  const sec = Math.floor(currentTime.value)
  const dur = Math.floor(duration.value)
  const epKey = `${item.value.id || item.value.title}__s${props.payload.seasonIndex || 0}e${currentEpIdx.value}`

  // Évite les écritures redondantes si rien n'a changé de manière significative
  if (epKey === lastSyncedItemKey) {
    if (isIframe.value) return
    if (!force && Math.abs(sec - lastSavedSeconds) < 15) return
    if (force && Math.abs(sec - lastSavedSeconds) < 3) return
  }

  lastSavedSeconds = sec
  lastSyncedItemKey = epKey

  store.saveWatchProgress({
    item: item.value,
    seasonIndex: props.payload.seasonIndex || 0,
    episodeIndex: currentEpIdx.value,
    seconds: sec,
    duration: dur,
  })
}

function onVideoPlaying() {
  isPlaying.value = true
  resetControlsTimer()
  if (!hasVerifiedPlayback.value) {
    hasVerifiedPlayback.value = true
    log(`Lecture vidéo réussie ✓ — ${item.value.title} (${currentStream.value?.label || 'Direct'})`)
  }
}

function onIframeLoad() {
  clearTimeout(iframeWatchTimer)
  const label = currentStream.value?.label || 'Embed'
  log(`Lecteur embed chargé ✓ — ${item.value.title} (${label})`)
  // On attend 20s de visionnage réel avant d'enregistrer dans l'historique / Firebase
  iframeWatchTimer = setTimeout(() => {
    hasVerifiedPlayback.value = true
    log(`Lecture vidéo confirmée (embed 20s) ✓ — ${item.value.title}`)
    saveProgressNow(true)
  }, 20000)
}

function onVideoLoaded() {
  if (!videoEl.value) return
  duration.value = videoEl.value.duration || 0
  const saved = store.getEpisodeProgress(
    item.value.id || item.value.title,
    props.payload.seasonIndex || 0,
    currentEpIdx.value
  )
  if (saved?.seconds && saved.seconds > 5 && (!duration.value || saved.seconds < duration.value - 10)) {
    videoEl.value.currentTime = saved.seconds
    store.showToast(`Reprise à ${formatTime(saved.seconds)}`)
  }
}

function switchEpisode(idx) {
  if (idx < 0 || idx >= episodes.value.length) return
  saveProgressNow(true)
  clearTimeout(iframeWatchTimer)
  hasVerifiedPlayback.value = false
  lastSavedSeconds = -1
  currentEpIdx.value = idx
  activeSourceIdx.value = 0
  currentTime.value = 0
}

watch(resolvedUrl, () => {
  clearTimeout(iframeWatchTimer)
  hasVerifiedPlayback.value = false
  lastSavedSeconds = -1
  initAutoVideoEngine()
})

onMounted(() => {
  initAutoVideoEngine()
  saveInterval = setInterval(() => saveProgressNow(false), 15000)
})

onUnmounted(() => {
  clearTimeout(hideTimer)
  clearTimeout(iframeWatchTimer)
  clearInterval(saveInterval)
  saveProgressNow(true)
  destroyEngines()
})
</script>

<template>
  <section class="v on" id="ply" :class="{ 'cinema-mode': isCinema }">
    <!-- Viewport Vidéo 16:9 strict (Portrait OK) -->
    <div class="player-viewport" @click="showControls = !showControls; resetControlsTimer()">
      <div class="player-overlay-top" :class="{ 'controls-hidden': !showControls && isPlaying }">
        <button type="button" class="player-back-btn" @click.stop="isCinema ? toggleCinema() : emit('back')" aria-label="Retour">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="m15 18-6-6 6-6"/></svg>
        </button>
        <div class="player-title-box">
          <div class="player-title-anime">{{ item.title || 'Lecteur MoviePlus' }}</div>
          <div class="player-title-ep">{{ currentEpisode.title || `Épisode ${currentEpIdx + 1}` }}</div>
        </div>
        <button type="button" class="player-back-btn" @click.stop="isLocked = !isLocked" :title="isLocked ? 'Déverrouiller' : 'Verrouiller'">
          <svg v-if="isLocked" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" stroke-width="2.2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
          <svg v-else width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/></svg>
        </button>
        <button type="button" class="player-back-btn" @click.stop="toggleCinema" aria-label="Mode Cinéma">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>
        </button>
      </div>

      <!-- Lecteur Direct Multi-Moteurs (auto-géré par l'app) -->
      <template v-if="currentStream && !isIframe">
        <video
          ref="videoEl"
          class="video-js vjs-default-skin"
          playsinline
          preload="auto"
          :style="{ objectFit: videoFit }"
          @play="isPlaying = true; resetControlsTimer()"
          @playing="onVideoPlaying"
          @pause="isPlaying = false; showControls = true; saveProgressNow(true)"
          @timeupdate="currentTime = videoEl?.currentTime || 0"
          @loadedmetadata="onVideoLoaded"
        ></video>

        <div v-if="!isLocked" class="custom-center-controls" :class="{ 'controls-hidden': !showControls && isPlaying }" @click.stop>
          <button type="button" class="ctrl-circle" @click="seekBy(-10)" title="-10s">
            <span style="font-size:11px;font-weight:800;">-10s</span>
          </button>
          <button type="button" class="ctrl-circle ctrl-play" @click="togglePlay">
            <svg v-if="!isPlaying" width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 3 20 12 6 21 6 3"/></svg>
            <svg v-else width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>
          </button>
          <button type="button" class="ctrl-circle" @click="seekBy(10)" title="+10s">
            <span style="font-size:11px;font-weight:800;">+10s</span>
          </button>
        </div>

        <div v-if="!isLocked" class="custom-bottom-bar" :class="{ 'controls-hidden': !showControls && isPlaying }" @click.stop>
          <div class="seek-track" @click="onSeekBarClick">
            <div class="seek-fill" :style="{ width: `${progressPercent}%` }"></div>
          </div>
          <div class="custom-bar-meta">
            <span>{{ formatTime(currentTime) }} / {{ formatTime(duration) }}</span>
            <div style="display:flex;gap:8px;align-items:center;">
              <button type="button" class="mini-pill" @click="cycleSpeed">{{ playbackRate }}x</button>
              <button type="button" class="mini-pill" @click="toggleFit">{{ videoFit === 'cover' ? 'Remplir' : '16:9' }}</button>
            </div>
          </div>
        </div>
      </template>

      <!-- Lecteur Embed Iframe (sans sandbox, comme AnimePlus) -->
      <iframe
        v-else-if="currentStream && isIframe"
        :key="resolvedUrl"
        :src="resolvedUrl"
        referrerpolicy="no-referrer"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
        style="border:0;width:100%;height:100%;background:#000;"
        @load="onIframeLoad"
      ></iframe>

      <div v-else class="empty-player-state">
        <p style="font-size:13px;color:var(--text-muted);">Aucun flux vidéo configuré pour ce titre.</p>
      </div>
    </div>

    <!-- Zone détails épurée sous la vidéo -->
    <div class="player-details-pane">
      <div class="player-action-row">
        <button type="button" class="player-action-chip" :disabled="currentEpIdx <= 0" @click="switchEpisode(currentEpIdx - 1)">
          Précédent
        </button>
        <button type="button" class="player-action-chip" @click="cycleSpeed">
          Vitesse : {{ playbackRate }}x
        </button>
        <button type="button" class="player-action-chip" @click="toggleFit">
          Ratio : {{ videoFit === 'cover' ? 'Remplir' : 'Original' }}
        </button>
        <button type="button" class="player-action-chip" :disabled="currentEpIdx >= episodes.length - 1" @click="switchEpisode(currentEpIdx + 1)">
          Suivant
        </button>
      </div>

      <!-- Sélecteur de lecteurs / sources -->
      <div v-if="streams.length" class="player-lecteurs-wrap">
        <div class="player-lecteurs-label">Lecteur / Source</div>
        <div class="player-lecteurs-rail">
          <button
            v-for="(s, idx) in streams"
            :key="idx"
            type="button"
            class="lecteur-btn"
            :class="{ active: activeSourceIdx === idx }"
            @click="activeSourceIdx = idx"
          >
            {{ s.label || `Lecteur ${idx + 1}` }}
          </button>
        </div>
      </div>

      <!-- Liste rapide des épisodes -->
      <div v-if="episodes.length > 1">
        <div class="section-title" style="font-size:16px;margin-bottom:10px;">
          <span>Épisodes</span>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;">
          <button
            v-for="(ep, idx) in episodes"
            :key="idx"
            type="button"
            class="player-action-chip"
            :class="{ 'btn-primary-glow': idx === currentEpIdx }"
            @click="switchEpisode(idx)"
            style="justify-content:space-between;"
          >
            <span>{{ ep.title || `Épisode ${idx + 1}` }}</span>
            <span v-if="idx === currentEpIdx" style="font-size:11px;">En cours</span>
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
#ply {
  background: #000;
  padding: 0;
  max-width: 100%;
  margin: 0;
  z-index: 120;
}
#ply.cinema-mode {
  position: fixed;
  inset: 0;
  width: 100vw;
  height: 100dvh;
  z-index: 9999;
}
#ply.cinema-mode .player-viewport {
  height: 100%;
  aspect-ratio: auto;
}
#ply.cinema-mode .player-details-pane {
  display: none;
}
.player-viewport {
  width: 100%;
  background: #000;
  position: relative;
  aspect-ratio: 16 / 9;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}
.player-viewport video,
.player-viewport iframe,
.player-viewport :deep(.plyr),
.player-viewport :deep(.video-js) {
  width: 100%;
  height: 100%;
  border: 0;
  background: #000;
}
.player-overlay-top {
  position: absolute;
  top: 0; left: 0; right: 0;
  padding: calc(env(safe-area-inset-top, 0px) + 8px) 12px 14px;
  background: linear-gradient(to bottom, rgba(0, 0, 0, 0.8) 0%, transparent 100%);
  display: flex;
  align-items: center;
  gap: 8px;
  z-index: 10;
  transition: opacity 0.25s ease;
}
.controls-hidden { opacity: 0; pointer-events: none; }
.player-title-box { flex: 1; min-width: 0; }
.player-title-anime {
  font-size: 13px;
  font-weight: 700;
  color: var(--accent);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.player-title-ep {
  font-size: 12px;
  color: #FFF;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.custom-center-controls {
  position: absolute;
  display: flex;
  align-items: center;
  gap: 20px;
  z-index: 9;
  transition: opacity 0.25s ease;
}
.ctrl-circle {
  width: 44px;
  height: 44px;
  border-radius: 999px;
  background: rgba(15, 25, 46, 0.72);
  backdrop-filter: blur(8px);
  border: 1px solid var(--border);
  color: #fff;
  display: grid;
  place-items: center;
}
.ctrl-play {
  width: 56px;
  height: 56px;
  background: var(--accent-gradient);
  color: #04070D;
  border: none;
  box-shadow: var(--accent-glow);
}
.custom-bottom-bar {
  position: absolute;
  bottom: 0; left: 0; right: 0;
  padding: 16px 12px 10px;
  background: linear-gradient(to top, rgba(0, 0, 0, 0.85) 0%, transparent 100%);
  z-index: 10;
  transition: opacity 0.25s ease;
}
.seek-track {
  width: 100%;
  height: 5px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.22);
  cursor: pointer;
  margin-bottom: 8px;
  overflow: hidden;
}
.seek-fill {
  height: 100%;
  background: var(--accent-gradient);
  border-radius: 999px;
}
.custom-bar-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11px;
  color: #E2E8F0;
}
.mini-pill {
  padding: 3px 8px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.14);
  color: #fff;
  font-size: 11px;
  font-weight: 700;
}
.empty-player-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 20px;
  text-align: center;
}
.player-details-pane {
  flex: 1;
  padding: 14px 16px calc(env(safe-area-inset-bottom, 0px) + 20px);
  background: var(--bg);
  overflow-y: auto;
}
.player-action-row {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 16px;
}
.player-lecteurs-wrap { margin-bottom: 16px; }
.player-lecteurs-label {
  font-size: 12px;
  font-weight: 700;
  color: var(--text-dim);
  text-transform: uppercase;
  margin-bottom: 8px;
}
.player-lecteurs-rail {
  display: flex;
  gap: 8px;
  overflow-x: auto;
  scrollbar-width: none;
}
.lecteur-btn {
  padding: 7px 14px;
  border-radius: var(--radius-full);
  background: var(--surface);
  border: 1px solid var(--border);
  color: var(--text-muted);
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
}
.lecteur-btn.active {
  background: var(--accent-soft);
  border-color: var(--accent);
  color: var(--accent);
}
</style>
