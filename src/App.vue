<script setup>
import { ref, computed, watch, defineAsyncComponent, onMounted, onUnmounted } from 'vue'
import { storeToRefs } from 'pinia'
import { useMoviePlusStore } from './stores/movieplus.js'
import { fetchTrending, searchCatalog } from './services/movies.js'

// Lazy loading des vues secondaires et modales
const GateScreen = defineAsyncComponent(() => import('./components/GateScreen.vue'))
const SetupScreen = defineAsyncComponent(() => import('./components/SetupScreen.vue'))
const DetailView = defineAsyncComponent(() => import('./components/DetailView.vue'))
const PlayerView = defineAsyncComponent(() => import('./components/PlayerView.vue'))
const WelcomeModal = defineAsyncComponent(() => import('./components/WelcomeModal.vue'))
const FeedbackModal = defineAsyncComponent(() => import('./components/FeedbackModal.vue'))

const CURRENT_VERSION = '1.0.0'

const store = useMoviePlusStore()
const {
  activeTab,
  query,
  splashDone,
  isAboutOpen,
  isWelcomeOpen,
  isFeedbackOpen,
  isSetupOpen,
  theme,
  animationsEnabled,
  quality,
  source,
  lockEnabled,
  gateUnlocked,
  homeCategory,
  searchFilter,
  libraryTab,
  user,
  favorites,
  history,
  lastWatch,
  detailItem,
  playerPayload,
  toastMessage,
} = storeToRefs(store)

const themes = [
  { id: 'cyber', label: 'Bleu Pâle', bg: 'linear-gradient(135deg, #0F192E 0%, #7DD3FC 100%)' },
  { id: 'sakura', label: 'Sakura', bg: 'linear-gradient(135deg, #12081A 0%, #EC4899 100%)' },
  { id: 'emerald', label: 'Émeraude', bg: 'linear-gradient(135deg, #06140F 0%, #10B981 100%)' },
  { id: 'solar', label: 'Solaire', bg: 'linear-gradient(135deg, #140B07 0%, #F97316 100%)' },
  { id: 'amethyst', label: 'Améthyste', bg: 'linear-gradient(135deg, #0A0618 0%, #8B5CF6 100%)' },
]

const homeCategories = [
  { id: 'all', label: 'Tous' },
  { id: 'vf', label: 'VF Uniquement' },
  { id: 'action', label: 'Action' },
  { id: 'scifi', label: 'Sci-Fi' },
  { id: 'drame', label: 'Drame' },
  { id: 'comedie', label: 'Comédie' },
]

const searchFilters = [
  { id: 'all', label: 'Tous' },
  { id: 'films', label: 'Films' },
  { id: 'series', label: 'Séries' },
  { id: 'vf', label: 'VF' },
]

const showMainNav = computed(() => {
  return splashDone.value && gateUnlocked.value && Boolean(user.value) && !isSetupOpen.value && !detailItem.value && !playerPayload.value
})

const libraryItems = computed(() => {
  return libraryTab.value === 'favs' ? favorites.value : history.value
})

// Catalogue Accueil (Lazy loading paginé)
const trendingItems = ref([])
const trendingPage = ref(1)
const trendingTotalPages = ref(1)
const loadingTrending = ref(false)

// Recherche (Debounce + Lazy loading paginé)
const searchResults = ref([])
const searchPage = ref(1)
const searchTotalPages = ref(1)
const loadingSearch = ref(false)
let searchDebounce = null

async function loadTrending(reset = true) {
  if (loadingTrending.value) return
  loadingTrending.value = true
  try {
    const nextPage = reset ? 1 : trendingPage.value + 1
    const res = await fetchTrending(nextPage, homeCategory.value)
    trendingItems.value = reset ? res.items : [...trendingItems.value, ...res.items]
    trendingPage.value = res.page
    trendingTotalPages.value = res.totalPages
  } catch {
    if (reset) trendingItems.value = []
  } finally {
    loadingTrending.value = false
  }
}

async function runSearch(reset = true) {
  const q = query.value.trim()
  if (!q) {
    searchResults.value = []
    return
  }
  if (loadingSearch.value) return
  loadingSearch.value = true
  try {
    const nextPage = reset ? 1 : searchPage.value + 1
    const res = await searchCatalog(q, searchFilter.value, nextPage)
    searchResults.value = reset ? res.items : [...searchResults.value, ...res.items]
    searchPage.value = res.page
    searchTotalPages.value = res.totalPages
  } catch {
    if (reset) searchResults.value = []
  } finally {
    loadingSearch.value = false
  }
}

watch(homeCategory, () => loadTrending(true))
watch([query, searchFilter], () => {
  clearTimeout(searchDebounce)
  if (!query.value.trim()) {
    searchResults.value = []
    return
  }
  searchDebounce = setTimeout(() => runSearch(true), 320)
})

// États MAJ MoviePlus & Installation AnimePlus
const updateStatus = ref('Consulte les nouveautés de la dernière version directement ici.')
const checkingUpdate = ref(false)
const updateAvailableUrl = ref('')
const updateAvailableVersion = ref('')

const installingAnimePlus = ref(false)
const animePlusStatus = ref('Découvre AnimePlus, notre app sœur pour regarder des animés sans pub.')

onMounted(() => {
  document.documentElement.setAttribute('data-theme', theme.value)
  if (user.value) {
    store.syncFromCloud().catch(() => {})
  }
  loadTrending(true)
  window.addEventListener('keydown', onKeydown)
  setTimeout(() => store.dismissSplash(), 2400)
})

onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
})

function onKeydown(e) {
  if (e.key === 'Escape') {
    if (isAboutOpen.value) store.closeAbout()
    if (isWelcomeOpen.value) store.closeWelcome()
    if (isFeedbackOpen.value) isFeedbackOpen.value = false
    if (playerPayload.value) store.closePlayer()
    else if (detailItem.value) store.closeDetail()
    if (!splashDone.value) store.dismissSplash()
  }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    store.selectTab('Recherche')
    document.querySelector('#search-input')?.focus()
  }
}

function pickTheme(t) {
  store.setTheme(t.id)
  store.showToast(`Palette activée : ${t.label}`)
}

function resumeLastWatch() {
  if (!lastWatch.value?.item) return
  store.openPlayer({
    item: lastWatch.value.item,
    seasonIndex: lastWatch.value.seasonIndex || 0,
    episodeIndex: lastWatch.value.episodeIndex || 0,
  })
}

function isVersionNewer(candidate, current) {
  const parts = v => String(v).replace(/^v/i, '').split('.').map(n => Number.parseInt(n, 10) || 0)
  const left = parts(candidate)
  const right = parts(current)
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    if ((left[i] || 0) !== (right[i] || 0)) return (left[i] || 0) > (right[i] || 0)
  }
  return false
}

function triggerDownload(url, filename) {
  const a = document.createElement('a')
  a.href = url
  a.target = '_blank'
  a.rel = 'noopener noreferrer'
  if (filename) a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
}

async function checkMoviePlusUpdate() {
  if (checkingUpdate.value) return
  checkingUpdate.value = true
  updateStatus.value = 'Recherche de mise à jour sur GitHub...'
  updateAvailableUrl.value = ''
  try {
    const res = await fetch('https://api.github.com/repos/Badley08/MoviePlus/releases/latest', {
      headers: { Accept: 'application/vnd.github+json' },
    })
    if (!res.ok) throw new Error('Aucune release trouvée')
    const data = await res.json()
    const latestTag = data.tag_name || data.name || ''
    const apkAsset = (data.assets || []).find(a => /\.apk$/i.test(a.name))
    const downloadUrl = apkAsset ? apkAsset.browser_download_url : (data.html_url || '')

    if (latestTag && isVersionNewer(latestTag, CURRENT_VERSION)) {
      updateAvailableVersion.value = latestTag
      updateAvailableUrl.value = downloadUrl
      updateStatus.value = `Nouvelle version ${latestTag} disponible !`
      store.showToast(`Mise à jour ${latestTag} disponible !`)
      if (downloadUrl) triggerDownload(downloadUrl, apkAsset?.name)
    } else {
      updateStatus.value = `MoviePlus v${CURRENT_VERSION} est déjà à jour.`
      store.showToast('MoviePlus est à jour.')
    }
  } catch {
    updateStatus.value = `MoviePlus v${CURRENT_VERSION} est à jour (aucune nouvelle release publiée).`
    store.showToast('Aucune mise à jour disponible.')
  } finally {
    checkingUpdate.value = false
  }
}

async function installAnimePlus() {
  if (installingAnimePlus.value) return
  installingAnimePlus.value = true
  animePlusStatus.value = 'Récupération de la dernière version d’AnimePlus...'
  try {
    const res = await fetch('https://api.github.com/repos/Badley08/AnimePlus/releases/latest', {
      headers: { Accept: 'application/vnd.github+json' },
    })
    if (!res.ok) throw new Error('Release introuvable')
    const data = await res.json()
    const apkAsset = (data.assets || []).find(a => /\.apk$/i.test(a.name))
    const downloadUrl = apkAsset
      ? apkAsset.browser_download_url
      : (data.html_url || 'https://github.com/Badley08/AnimePlus/releases/latest')
    const version = data.tag_name || 'dernière version'
    animePlusStatus.value = `Téléchargement d’AnimePlus (${version}) lancé !`
    store.showToast(`Téléchargement AnimePlus (${version})...`)
    triggerDownload(downloadUrl, apkAsset?.name || 'AnimePlus.apk')
  } catch {
    const fallbackUrl = 'https://github.com/Badley08/AnimePlus/releases/latest'
    animePlusStatus.value = 'Ouverture de la page de téléchargement AnimePlus...'
    store.showToast('Ouverture d’AnimePlus sur GitHub')
    triggerDownload(fallbackUrl)
  } finally {
    installingAnimePlus.value = false
  }
}
</script>

<template>
  <div class="app" :class="{ 'motion-disabled': !animationsEnabled }">

    <!-- ░░ 1. SPLASH SCREEN ░░ -->
    <Transition name="splash-out">
      <div v-if="!splashDone" id="splash" class="v on" @click="store.dismissSplash()">
        <div class="splash-center">
          <div class="logo-wrap">
            <svg class="draw-logo" viewBox="0 0 120 120" fill="none" role="img" aria-label="MoviePlus">
              <polygon
                class="dl-hex"
                pathLength="1"
                points="60,7 106,32.5 106,87.5 60,113 14,87.5 14,32.5"
              />
              <line class="dl-plus-v" pathLength="1" x1="60" y1="45" x2="60" y2="75" />
              <line class="dl-plus-h" pathLength="1" x1="45" y1="60" x2="75" y2="60" />
            </svg>
          </div>
          <div class="word">movie<span>plus</span></div>
          <p class="splash-sub">Votre Cinéma Sans Pub</p>
        </div>
        <div class="splash-credits">
          Idée par <b>King &amp; Strong</b> · Dev par <b>Karlito</b>
        </div>
        <div class="splash-ver">v{{ CURRENT_VERSION }}</div>
      </div>
    </Transition>

    <!-- ░░ 2. GATE (CODES : KARLITO, KING, STRONG, MOVIEPLUS) ░░ -->
    <GateScreen v-if="splashDone && !gateUnlocked" @unlocked="store.unlockGate()" />

    <!-- ░░ 3. SETUP / CONNEXION COMPTE OBLIGATOIRE ░░ -->
    <SetupScreen v-else-if="splashDone && (!user || isSetupOpen)" :required="!user" @close="isSetupOpen = false" />

    <!-- ░░ 4. LECTEUR VIDÉO CUSTOMISÉ ░░ -->
    <PlayerView v-else-if="splashDone && playerPayload" :payload="playerPayload" @back="store.closePlayer()" />

    <!-- ░░ 5. FICHE FILM / SÉRIE ░░ -->
    <DetailView
      v-else-if="splashDone && detailItem"
      :item="detailItem"
      @back="store.closeDetail()"
      @play="store.openPlayer($event)"
    />

    <!-- ░░ 6. VUES PRINCIPALES ░░ -->
    <template v-else-if="splashDone && gateUnlocked">

      <!-- ACCUEIL -->
      <section class="v" :class="{ on: activeTab === 'Accueil' }" id="home">
        <!-- Reprendre la lecture (si historique réel) ou Hero Spotlight -->
        <div v-if="lastWatch?.item" class="resume-card" @click="resumeLastWatch">
          <div class="resume-thumb" :style="lastWatch.item.poster ? { backgroundImage: `url('${lastWatch.item.poster}')` } : {}">
            <div class="play-mini">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"/></svg>
            </div>
          </div>
          <div class="resume-info">
            <div class="resume-tag">Reprendre la lecture</div>
            <div class="resume-title">{{ lastWatch.item.title }}</div>
            <div class="resume-progress-bar">
              <div class="resume-progress-fill" :style="{ width: `${lastWatch.percent || 0}%` }"></div>
            </div>
          </div>
        </div>

        <div v-else class="hero-spotlight">
          <div
            class="hero-spotlight-bg"
            :style="trendingItems[0]?.backdrop || trendingItems[0]?.poster ? { backgroundImage: `url('${trendingItems[0].backdrop || trendingItems[0].poster}')`, backgroundSize: 'cover', backgroundPosition: 'center' } : {}"
          ></div>
          <div class="hero-spotlight-overlay"></div>
          <div class="hero-content">
            <span class="hero-badge">À LA UNE</span>
            <h1 class="hero-title">{{ trendingItems[0]?.title || 'Explore le Catalogue' }}</h1>
            <p class="hero-subtitle">{{ trendingItems[0]?.synopsis || 'Découvre tes films et séries en haute définition, sans aucune publicité.' }}</p>
            <button
              class="hero-action-btn"
              type="button"
              @click="trendingItems[0] ? store.openDetail(trendingItems[0]) : store.selectTab('Recherche')"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"/></svg>
              {{ trendingItems[0] ? 'Regarder' : 'Explorer' }}
            </button>
          </div>
        </div>

        <!-- Filtres par catégories -->
        <div class="rail" id="home-categories-rail" style="padding-bottom:6px;margin-bottom:6px;">
          <button
            v-for="cat in homeCategories"
            :key="cat.id"
            type="button"
            class="badge-pill cat-pill"
            :class="{ on: homeCategory === cat.id }"
            @click="homeCategory = cat.id"
          >
            {{ cat.label }}
          </button>
        </div>

        <!-- Tendances du Moment (contenu vide propre, sans démo bidon) -->
        <div class="section-header">
          <div class="section-title">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>
            <span>Tendances <b>du Moment</b></span>
          </div>
          <button type="button" class="section-more" @click="store.selectTab('Recherche')">
            <span>Voir tout</span>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="m9 18 6-6-6-6"/></svg>
          </button>
        </div>

        <div v-if="loadingTrending && !trendingItems.length" class="rail">
          <div v-for="n in 4" :key="n" class="anime-card">
            <div class="anime-card-poster img-skeleton"></div>
            <div class="anime-card-body">
              <div class="img-skeleton" style="height:14px;border-radius:6px;"></div>
            </div>
          </div>
        </div>
        <div v-else-if="trendingItems.length" class="rail" id="hr">
          <div
            v-for="item in trendingItems"
            :key="item.id"
            class="anime-card"
            @click="store.openDetail(item)"
          >
            <div class="anime-card-poster img-skeleton">
              <img v-if="item.poster" :src="item.poster" :alt="item.title" loading="lazy" decoding="async">
              <div v-else class="poster-placeholder">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="2" y="2" width="20" height="20" rx="4"/><path d="m10 8 6 4-6 4V8z"/></svg>
              </div>
              <div class="anime-card-badges">
                <span class="badge-pill badge-film">{{ item.type }}</span>
              </div>
            </div>
            <div class="anime-card-body">
              <div class="anime-card-title">{{ item.title }}</div>
            </div>
          </div>
          <button
            v-if="trendingPage < trendingTotalPages"
            type="button"
            class="anime-card"
            @click="loadTrending(false)"
            style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;min-height:130px;color:var(--accent);font-size:12px;font-weight:700;"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>
            <span>{{ loadingTrending ? 'Chargement...' : 'Charger plus' }}</span>
          </button>
        </div>
        <div v-else class="empty-card">
          Aucune tendance chargée pour le moment.<br>
          <span style="font-size:12px;opacity:.75;">Vérifie ta connexion internet.</span>
        </div>

        <!-- Ma Liste Favoris -->
        <div class="section-header">
          <div class="section-title">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/></svg>
            <span>Ma Liste <b>Favoris</b></span>
          </div>
        </div>

        <div v-if="favorites.length" class="rail">
          <div v-for="fav in favorites" :key="fav.id || fav.title" class="anime-card" @click="store.openDetail(fav)">
            <div class="anime-card-poster">
              <img v-if="fav.poster" :src="fav.poster" :alt="fav.title">
              <div v-else class="poster-placeholder">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="2" y="2" width="20" height="20" rx="4"/><path d="m10 8 6 4-6 4V8z"/></svg>
              </div>
            </div>
            <div class="anime-card-body">
              <div class="anime-card-title">{{ fav.title }}</div>
            </div>
          </div>
        </div>
        <div v-else class="empty-card">
          Aucun film favori pour l’instant.
        </div>
      </section>

      <!-- RECHERCHE -->
      <section class="v" :class="{ on: activeTab === 'Recherche' }" id="search">
        <div class="section-header" style="margin-top:0;">
          <div class="section-title">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>
            <span>Explorer le Catalogue</span>
          </div>
        </div>

        <div class="sf">
          <svg class="sf-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>
          <input
            id="search-input"
            class="field"
            type="search"
            inputmode="search"
            placeholder="Rechercher un film, une série, un genre..."
            v-model="query"
            autocomplete="off"
            spellcheck="false"
          />
          <button v-if="query" class="clr" type="button" @click="query = ''" aria-label="Effacer">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M18 6 6 18M6 6l12 12"/></svg>
          </button>
        </div>

        <div style="display:flex;gap:6px;align-items:center;margin-bottom:14px;overflow-x:auto;padding-bottom:2px;">
          <button
            v-for="f in searchFilters"
            :key="f.id"
            type="button"
            class="source-chip"
            :class="{ on: searchFilter === f.id }"
            @click="searchFilter = f.id"
          >
            {{ f.label }}
          </button>
        </div>

        <div v-if="!query" class="sug">
          <button
            v-for="s in ['Action', 'Science-Fiction', 'Comédie', 'Drame', 'Thriller']"
            :key="s"
            type="button"
            class="rec"
            @click="query = s"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>
            <span>{{ s }}</span>
          </button>
        </div>

        <div v-else-if="loadingSearch && !searchResults.length" class="grid">
          <div v-for="n in 4" :key="n" class="anime-card" style="width:100%;">
            <div class="anime-card-poster img-skeleton"></div>
            <div class="anime-card-body">
              <div class="img-skeleton" style="height:14px;border-radius:6px;"></div>
            </div>
          </div>
        </div>
        <div v-else-if="searchResults.length">
          <div class="grid">
            <div
              v-for="item in searchResults"
              :key="item.id"
              class="anime-card"
              style="width:100%;"
              @click="store.openDetail(item)"
            >
              <div class="anime-card-poster img-skeleton">
                <img v-if="item.poster" :src="item.poster" :alt="item.title" loading="lazy" decoding="async">
                <div v-else class="poster-placeholder">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="2" y="2" width="20" height="20" rx="4"/><path d="m10 8 6 4-6 4V8z"/></svg>
                </div>
                <div class="anime-card-badges">
                  <span class="badge-pill badge-film">{{ item.type }}</span>
                </div>
              </div>
              <div class="anime-card-body">
                <div class="anime-card-title">{{ item.title }}</div>
              </div>
            </div>
          </div>
          <div v-if="searchPage < searchTotalPages" style="text-align:center;margin-top:16px;">
            <button type="button" class="player-action-chip btn-primary-glow" :disabled="loadingSearch" @click="runSearch(false)">
              {{ loadingSearch ? 'Chargement...' : 'Charger plus' }}
            </button>
          </div>
        </div>
        <div v-else class="empty-card" style="margin-top:20px;">
          Aucun résultat pour <b style="color:var(--text);">« {{ query }} »</b>
        </div>
      </section>

      <!-- BIBLIOTHÈQUE -->
      <section class="v" :class="{ on: activeTab === 'Bibliothèque' }" id="lib">
        <div class="section-header" style="margin-top:0;">
          <div class="section-title">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/></svg>
            <span>Bibliothèque</span>
          </div>
        </div>

        <div style="display:flex;gap:8px;margin-bottom:18px;">
          <button
            type="button"
            class="badge-pill cat-pill"
            :class="{ on: libraryTab === 'favs' }"
            @click="libraryTab = 'favs'"
            style="padding:8px 18px;font-size:13px;"
          >
            Favoris
          </button>
          <button
            type="button"
            class="badge-pill cat-pill"
            :class="{ on: libraryTab === 'hist' }"
            @click="libraryTab = 'hist'"
            style="padding:8px 18px;font-size:13px;"
          >
            Historique
          </button>
        </div>

        <div v-if="libraryItems.length" class="grid">
          <div v-for="item in libraryItems" :key="item.id || item.title" class="anime-card" style="width:100%;" @click="store.openDetail(item)">
            <div class="anime-card-poster">
              <img v-if="item.poster" :src="item.poster" :alt="item.title">
              <div v-else class="poster-placeholder">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="2" y="2" width="20" height="20" rx="4"/><path d="m10 8 6 4-6 4V8z"/></svg>
              </div>
            </div>
            <div class="anime-card-body">
              <div class="anime-card-title">{{ item.title }}</div>
            </div>
          </div>
        </div>
        <div v-else class="empty-card" style="margin-top:16px;">
          <span v-if="libraryTab === 'favs'">Aucun film en favoris pour l’instant.</span>
          <span v-else>Ton historique de lecture est vide.</span>
          <br><br>
          <button class="hero-action-btn" type="button" @click="store.selectTab('Recherche')">
            Parcourir les films
          </button>
        </div>
      </section>

      <!-- PARAMÈTRES -->
      <section class="v" :class="{ on: activeTab === 'Réglages' }" id="set">
        <div class="section-header" style="margin-top:0;">
          <div class="section-title">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
            <span>Paramètres</span>
          </div>
        </div>

        <!-- Compte & Synchronisation DB -->
        <div class="settings-card">
          <div class="set-row-inline">
            <div style="display:flex;align-items:center;gap:12px;min-width:0;">
              <div class="brand-icon" style="width:44px;height:44px;border-radius:12px;flex-shrink:0;">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
              </div>
              <div style="min-width:0;">
                <b style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">{{ user ? (user.displayName || 'Mon compte') : 'Compte MoviePlus' }}</b>
                <p style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">{{ user ? user.email : 'Connecte-toi pour sauvegarder ta progression' }}</p>
              </div>
            </div>
            <button v-if="!user" type="button" class="player-action-chip btn-primary-glow" @click="isSetupOpen = true">
              Connexion
            </button>
            <button v-else type="button" class="player-action-chip" @click="store.logout()">
              Déconnexion
            </button>
          </div>
        </div>

        <!-- Ton avis compte (Note sur 10 stockée en DB) -->
        <div class="settings-card">
          <div class="set-card-head">
            <svg class="set-icon" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
            <div>
              <b>Ton avis compte</b>
              <p>Note l’application sur 10 et partage ton ressenti</p>
            </div>
          </div>
          <button class="player-action-chip btn-primary-glow" type="button" @click="isFeedbackOpen = true" style="width:100%;justify-content:center;">
            Donner mon avis
          </button>
        </div>

        <!-- Palette de Couleurs (5 Thèmes Pâles) -->
        <div class="settings-card">
          <div class="set-card-head">
            <svg class="set-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/></svg>
            <div>
              <b>Palette de Couleurs</b>
              <p>Teintes douces pour l’interface</p>
            </div>
          </div>
          <div class="theme-picker-grid">
            <button
              v-for="t in themes"
              :key="t.id"
              type="button"
              class="theme-swatch"
              :class="{ active: theme === t.id }"
              :style="{ background: t.bg }"
              :title="t.label"
              @click="pickTheme(t)"
            >
              <svg v-if="theme === t.id" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="20 6 9 17 4 12"/></svg>
            </button>
          </div>
        </div>

        <!-- Envie de regarder des animés ? Installer AnimePlus -->
        <div class="settings-card">
          <div class="set-card-head">
            <svg class="set-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="5 3 19 12 5 21 5 3"/></svg>
            <div>
              <b>Envie de regarder des animés ?</b>
              <p>Installe <b>AnimePlus</b>, notre app sœur sans pub</p>
            </div>
          </div>
          <div class="status-box">{{ animePlusStatus }}</div>
          <button
            class="player-action-chip btn-primary-glow"
            type="button"
            :disabled="installingAnimePlus"
            @click="installAnimePlus"
            style="width:100%;justify-content:center;"
          >
            {{ installingAnimePlus ? 'Récupération...' : 'Installer AnimePlus' }}
          </button>
        </div>

        <!-- Mises à jour MoviePlus -->
        <div class="settings-card">
          <div class="set-card-head">
            <svg class="set-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>
            <div>
              <b>Mises à jour</b>
              <p>Version actuelle : <b style="color:var(--accent);">v{{ CURRENT_VERSION }}</b></p>
            </div>
          </div>
          <div class="status-box">{{ updateStatus }}</div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;">
            <button
              class="player-action-chip btn-primary-glow"
              type="button"
              :disabled="checkingUpdate"
              @click="checkMoviePlusUpdate"
              style="flex:1;justify-content:center;"
            >
              {{ checkingUpdate ? 'Vérification...' : 'Vérifier les MAJ' }}
            </button>
            <button
              v-if="updateAvailableUrl"
              class="player-action-chip"
              type="button"
              @click="triggerDownload(updateAvailableUrl)"
              style="flex:1;justify-content:center;border-color:var(--accent);color:var(--accent);"
            >
              Télécharger {{ updateAvailableVersion }}
            </button>
          </div>
        </div>

        <!-- Source de Streaming -->
        <div class="settings-card">
          <div class="set-card-head">
            <svg class="set-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="2" width="20" height="8" rx="2"/><rect x="2" y="14" width="20" height="8" rx="2"/></svg>
            <div>
              <b>Source de Streaming</b>
              <p>Choix de la source principale</p>
            </div>
          </div>
          <div style="display:grid;grid-template-columns:repeat(3, 1fr);gap:6px;">
            <button type="button" class="source-chip" :class="{ on: source === 'all' }" @click="store.setSource('all')">Toutes</button>
            <button type="button" class="source-chip" :class="{ on: source === 'tmdb' }" @click="store.setSource('tmdb')">Catalogue HD</button>
            <button type="button" class="source-chip" :class="{ on: source === 'cine' }" @click="store.setSource('cine')">Cinéma</button>
          </div>
        </div>

        <!-- Qualité par Défaut -->
        <div class="settings-card">
          <div class="set-card-head">
            <svg class="set-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg>
            <div>
              <b>Qualité par Défaut</b>
              <p>Résolution de lecture et téléchargement</p>
            </div>
          </div>
          <div style="display:grid;grid-template-columns:repeat(3, 1fr);gap:8px;">
            <button
              v-for="q in ['480p', '720p', '1080p']"
              :key="q"
              type="button"
              class="player-action-chip"
              :class="{ 'btn-primary-glow': quality === q }"
              @click="store.setQuality(q)"
              style="justify-content:center;"
            >{{ q }}</button>
          </div>
        </div>

        <!-- Animations -->
        <div class="settings-card">
          <div class="set-row-inline">
            <div>
              <b>Animations de l’interface</b>
              <p>Transitions fluides et effets visuels</p>
            </div>
            <button
              type="button"
              class="player-action-chip"
              :class="{ 'btn-primary-glow': animationsEnabled }"
              @click="store.toggleAnimations()"
            >
              {{ animationsEnabled ? 'Activées' : 'Désactivées' }}
            </button>
          </div>
        </div>

        <!-- Sécurité au Lancement -->
        <div class="settings-card">
          <div class="set-row-inline">
            <div>
              <b>Sécurité au Lancement</b>
              <p>Demander le code d’accès à l’ouverture</p>
            </div>
            <button
              type="button"
              class="player-action-chip"
              :class="{ 'btn-primary-glow': lockEnabled }"
              @click="store.toggleLock()"
            >
              {{ lockEnabled ? 'Activé' : 'Désactivé' }}
            </button>
          </div>
        </div>

        <!-- Nettoyage -->
        <div class="settings-card">
          <div class="set-row-inline">
            <div>
              <b>Nettoyage de l’Application</b>
              <p>Vider l’historique et la progression locale</p>
            </div>
            <button
              type="button"
              class="player-action-chip"
              @click="store.cleanCache()"
              style="border-color:var(--danger);color:var(--danger);"
            >
              Nettoyer
            </button>
          </div>
        </div>

        <!-- Nouveautés v1.0.0 & À propos -->
        <div class="settings-card">
          <div class="set-row-inline" @click="store.openWelcome()" style="cursor:pointer;margin-bottom:12px;padding-bottom:12px;border-bottom:1px solid var(--border);">
            <div>
              <b>Nouveautés v{{ CURRENT_VERSION }}</b>
              <p>Voir ce qu’inclut la première version</p>
            </div>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" stroke-width="2"><path d="m9 18 6-6-6-6"/></svg>
          </div>
          <div class="set-row-inline" @click="store.openAbout()" style="cursor:pointer;">
            <div>
              <b>À propos &amp; Crédits</b>
              <p>Idée par King &amp; Strong · Dev par Karlito</p>
            </div>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" stroke-width="2"><path d="m9 18 6-6-6-6"/></svg>
          </div>
        </div>

        <div class="notice">
          <b>Usage Privé Strict</b> — MoviePlus v{{ CURRENT_VERSION }}. Aucune vidéo n’est hébergée sur nos serveurs.
        </div>

        <div style="text-align:center;padding:16px 8px 4px;color:var(--text-dim);font-size:12px;line-height:1.6;">
          <b style="color:var(--text-muted);">MoviePlus v{{ CURRENT_VERSION }}</b><br>
          Idée par <b>King &amp; Strong</b> • Développé par <b>Karlito</b>
        </div>
      </section>
    </template>

    <!-- ░░ NAVIGATION BASSE FLOTTANTE ░░ -->
    <Transition name="nav-appear">
      <nav v-if="showMainNav" class="nav" id="tabs">
        <button type="button" class="nav-item" :class="{ on: activeTab === 'Accueil' }" @click="store.selectTab('Accueil')">
          <span class="nav-pill">
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
          </span>
          <span>Accueil</span>
        </button>

        <button type="button" class="nav-item" :class="{ on: activeTab === 'Recherche' }" @click="store.selectTab('Recherche')">
          <span class="nav-pill">
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>
          </span>
          <span>Recherche</span>
        </button>

        <button type="button" class="nav-item" :class="{ on: activeTab === 'Bibliothèque' }" @click="store.selectTab('Bibliothèque')">
          <span class="nav-pill">
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/></svg>
          </span>
          <span>Bibliothèque</span>
        </button>

        <button type="button" class="nav-item" :class="{ on: activeTab === 'Réglages' }" @click="store.selectTab('Réglages')">
          <span class="nav-pill">
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
          </span>
          <span>Paramètres</span>
        </button>
      </nav>
    </Transition>

    <!-- ░░ TOAST ░░ -->
    <div v-if="toastMessage" id="toast">{{ toastMessage }}</div>

    <!-- ░░ WELCOME MODAL (LAZY) ░░ -->
    <WelcomeModal v-if="isWelcomeOpen" @close="store.closeWelcome()" />

    <!-- ░░ FEEDBACK MODAL (LAZY) ░░ -->
    <FeedbackModal v-if="isFeedbackOpen" :version="CURRENT_VERSION" @close="isFeedbackOpen = false" />

    <!-- ░░ ABOUT MODAL ░░ -->
    <Transition name="modal">
      <div v-if="isAboutOpen" class="modal-overlay" @click.self="store.closeAbout()">
        <div class="modal-box" role="dialog" aria-modal="true" aria-label="Crédits MoviePlus">
          <div class="modal-header">
            <span class="modal-title">À propos de MoviePlus</span>
            <button type="button" class="modal-close" @click="store.closeAbout()" aria-label="Fermer">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6 6 18M6 6l12 12"/></svg>
            </button>
          </div>

          <div style="display:flex;flex-direction:column;align-items:center;gap:8px;padding:18px 0 14px;">
            <svg viewBox="0 0 120 120" fill="none" width="54" height="54" aria-hidden="true">
              <polygon points="60,7 106,32.5 106,87.5 60,113 14,87.5 14,32.5"
                fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="3.5" stroke-linejoin="round"/>
              <line x1="60" y1="45" x2="60" y2="75" stroke="var(--accent)" stroke-width="5" stroke-linecap="round"/>
              <line x1="45" y1="60" x2="75" y2="60" stroke="var(--accent)" stroke-width="5" stroke-linecap="round"/>
            </svg>
            <span style="font-size:22px;font-weight:900;color:var(--text);">movie<span style="color:var(--accent);">plus</span></span>
            <span style="font-size:12px;color:var(--text-muted);">Version {{ CURRENT_VERSION }}</span>
          </div>

          <div class="about-list">
            <div class="about-row"><span>Idée &amp; conception</span><b>King &amp; Strong</b></div>
            <div class="about-row"><span>Développement</span><b>Karlito</b></div>
            <div class="about-row"><span>Logo MoviePlus</span><b>King</b></div>
          </div>

          <div class="notice" style="margin-top:12px;">
            Fait avec passion.
          </div>
        </div>
      </div>
    </Transition>

  </div>
</template>

<style>
/* =====================================================================
   5 PALETTES PÂLES & DOUCES (PORTRAIT READY)
   ===================================================================== */
:root, [data-theme="cyber"] {
  --bg:               #0F192E;
  --bg-darker:        #0B1324;
  --surface:          #172542;
  --surface-2:        #203358;
  --surface-glass:    rgba(20, 33, 60, 0.90);
  --surface-card:     rgba(26, 42, 74, 0.68);
  --border:           rgba(125, 211, 252, 0.22);
  --border-strong:    rgba(125, 211, 252, 0.45);
  --border-glow:      0 0 14px rgba(125, 211, 252, 0.22);
  --text:             #F8FAFC;
  --text-muted:       #B4C6E0;
  --text-dim:         #7C93B5;
  --accent:           #7DD3FC;
  --accent-secondary: #60A5FA;
  --accent-gradient:  linear-gradient(135deg, #7DD3FC 0%, #60A5FA 100%);
  --accent-glow:      0 0 18px rgba(125, 211, 252, 0.35);
  --accent-soft:      rgba(125, 211, 252, 0.16);
  --danger:           #FCA5A5;
  --success:          #6EE7B7;
  --gold:             #FDE68A;
  --font:             'Outfit', system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  --radius-sm:        8px;
  --radius-md:        14px;
  --radius-lg:        20px;
  --radius-full:      9999px;
  --shadow-card:      0 8px 24px -4px rgba(0, 0, 0, 0.35);
  --shadow-elevated:  0 20px 40px -8px rgba(0, 0, 0, 0.55);
}

[data-theme="sakura"] {
  --bg:               #12081A;
  --bg-darker:        #0B0410;
  --surface:          #1C0F29;
  --surface-2:        #28163A;
  --surface-glass:    rgba(24, 13, 36, 0.90);
  --surface-card:     rgba(32, 18, 48, 0.72);
  --border:           rgba(236, 72, 153, 0.28);
  --border-strong:    rgba(236, 72, 153, 0.55);
  --border-glow:      0 0 14px rgba(236, 72, 153, 0.28);
  --text:             #FDF2F8;
  --text-muted:       #E9D5FF;
  --text-dim:         #A855F7;
  --accent:           #EC4899;
  --accent-secondary: #A855F7;
  --accent-gradient:  linear-gradient(135deg, #EC4899 0%, #A855F7 100%);
  --accent-glow:      0 0 18px rgba(236, 72, 153, 0.40);
  --accent-soft:      rgba(236, 72, 153, 0.18);
}

[data-theme="emerald"] {
  --bg:               #06140F;
  --bg-darker:        #030D09;
  --surface:          #0E231C;
  --surface-2:        #15352B;
  --surface-glass:    rgba(12, 31, 25, 0.90);
  --surface-card:     rgba(18, 44, 36, 0.72);
  --border:           rgba(16, 185, 129, 0.28);
  --border-strong:    rgba(16, 185, 129, 0.55);
  --border-glow:      0 0 14px rgba(16, 185, 129, 0.28);
  --text:             #ECFDF5;
  --text-muted:       #A7F3D0;
  --text-dim:         #10B981;
  --accent:           #10B981;
  --accent-secondary: #06B6D4;
  --accent-gradient:  linear-gradient(135deg, #10B981 0%, #06B6D4 100%);
  --accent-glow:      0 0 18px rgba(16, 185, 129, 0.40);
  --accent-soft:      rgba(16, 185, 129, 0.18);
}

[data-theme="solar"] {
  --bg:               #140B07;
  --bg-darker:        #0D0603;
  --surface:          #22140D;
  --surface-2:        #331E14;
  --surface-glass:    rgba(30, 18, 12, 0.90);
  --surface-card:     rgba(42, 25, 17, 0.72);
  --border:           rgba(249, 115, 22, 0.28);
  --border-strong:    rgba(249, 115, 22, 0.55);
  --border-glow:      0 0 14px rgba(249, 115, 22, 0.28);
  --text:             #FFF7ED;
  --text-muted:       #FED7AA;
  --text-dim:         #F97316;
  --accent:           #F97316;
  --accent-secondary: #FBBF24;
  --accent-gradient:  linear-gradient(135deg, #F97316 0%, #FBBF24 100%);
  --accent-glow:      0 0 18px rgba(249, 115, 22, 0.40);
  --accent-soft:      rgba(249, 115, 22, 0.18);
}

[data-theme="amethyst"] {
  --bg:               #0A0618;
  --bg-darker:        #060310;
  --surface:          #140D2E;
  --surface-2:        #201647;
  --surface-glass:    rgba(18, 12, 42, 0.90);
  --surface-card:     rgba(26, 18, 58, 0.72);
  --border:           rgba(139, 92, 246, 0.30);
  --border-strong:    rgba(139, 92, 246, 0.58);
  --border-glow:      0 0 14px rgba(139, 92, 246, 0.32);
  --text:             #F5F3FF;
  --text-muted:       #DDD6FE;
  --text-dim:         #8B5CF6;
  --accent:           #8B5CF6;
  --accent-secondary: #6366F1;
  --accent-gradient:  linear-gradient(135deg, #8B5CF6 0%, #6366F1 100%);
  --accent-glow:      0 0 18px rgba(139, 92, 246, 0.42);
  --accent-soft:      rgba(139, 92, 246, 0.20);
}

* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
  -webkit-tap-highlight-color: transparent;
  user-select: none;
}

input, textarea, select { user-select: text; }

/* Supprime la croix native sur les champs de recherche et le bouton clear de type=search */
input::-webkit-search-cancel-button,
input::-webkit-search-decoration,
input::-webkit-search-results-button,
input::-webkit-search-results-decoration {
  -webkit-appearance: none;
  appearance: none;
  display: none;
}

html, body {
  width: 100%;
  height: 100%;
  overflow: hidden;
  background-color: var(--bg);
  color: var(--text);
  font-family: var(--font);
  font-size: 15px;
  line-height: 1.45;
  -webkit-font-smoothing: antialiased;
}

body {
  background:
    radial-gradient(circle at 20% -10%, var(--accent-soft), transparent 52%),
    radial-gradient(circle at 80% 110%, var(--accent-soft), transparent 60%),
    var(--bg);
  transition: background-color 0.35s cubic-bezier(0.22, 1, 0.36, 1), color 0.35s ease;
}

button {
  background: none;
  border: none;
  cursor: pointer;
  color: inherit;
  font: inherit;
  touch-action: manipulation;
  transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1), filter 0.18s ease, background-color 0.2s ease, border-color 0.2s ease;
}
button:not(:disabled):active { transform: scale(.96); }
input, select, textarea { background: none; border: none; outline: none; color: inherit; font: inherit; width: 100%; }

.app {
  width: 100vw;
  height: 100dvh;
  position: relative;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.brand-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius-md);
  background: var(--accent-soft);
  color: var(--accent);
  border: 1px solid var(--border);
}

/* =====================================================================
   SCREENS (ANIMATIONS FLUIDES GPU)
   ===================================================================== */
.v {
  position: absolute;
  inset: 0;
  display: none;
  flex-direction: column;
  overflow-y: auto;
  overflow-x: hidden;
  padding: calc(env(safe-area-inset-top, 0px) + 18px) 16px calc(env(safe-area-inset-bottom, 0px) + 96px);
  -webkit-overflow-scrolling: touch;
  max-width: 1100px;
  margin: 0 auto;
  width: 100%;
  scrollbar-width: none;
  will-change: opacity, transform;
}
.v::-webkit-scrollbar { display: none; }
.v.on {
  display: flex;
  animation: screenFade 0.32s cubic-bezier(0.22, 1, 0.36, 1) both;
}

@keyframes screenFade {
  from { opacity: 0; transform: translateY(10px) scale(0.985); }
  to   { opacity: 1; transform: translateY(0) scale(1); }
}

/* =====================================================================
   SPLASH SCREEN
   ===================================================================== */
#splash {
  position: fixed;
  inset: 0;
  max-width: none;
  z-index: 1000;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  background: radial-gradient(circle at 50% 45%, var(--accent-soft) 0%, var(--bg) 78%);
  padding: 24px;
  cursor: pointer;
}

.splash-center {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  margin: auto 0;
}

.draw-logo {
  width: 104px;
  height: 104px;
  filter: drop-shadow(0 0 22px var(--accent-glow));
}

.dl-hex {
  stroke: var(--accent);
  stroke-width: 3.5;
  stroke-linejoin: round;
  fill: var(--accent-soft);
  stroke-dasharray: 1;
  stroke-dashoffset: 1;
  animation: draw 1.1s cubic-bezier(0.22, 1, 0.36, 1) forwards;
}

.dl-plus-v,
.dl-plus-h {
  stroke: var(--accent);
  stroke-width: 4.5;
  stroke-linecap: round;
  stroke-dasharray: 1;
  stroke-dashoffset: 1;
  animation: draw 0.55s cubic-bezier(0.22, 1, 0.36, 1) 0.75s forwards;
}

@keyframes draw { to { stroke-dashoffset: 0; } }
@keyframes fadeIn { to { opacity: 1; } }

.word {
  font-size: 32px;
  font-weight: 900;
  letter-spacing: -0.5px;
  margin-top: 18px;
  color: var(--text);
  opacity: 0;
  animation: fadeIn 0.5s ease 0.85s forwards;
}
.word span { color: var(--accent); }

.splash-sub {
  color: var(--text-muted);
  font-size: 13px;
  margin-top: 8px;
  letter-spacing: 1.5px;
  text-transform: uppercase;
  font-weight: 700;
  opacity: 0;
  animation: fadeIn 0.5s ease 1.05s forwards;
}

.splash-credits {
  margin-top: auto;
  font-size: 13px;
  color: var(--text-dim);
  padding-bottom: calc(env(safe-area-inset-bottom, 0px) + 20px);
  opacity: 0;
  animation: fadeIn 0.5s ease 1.2s forwards;
}
.splash-credits b { color: var(--text-muted); }

.splash-ver {
  position: absolute;
  bottom: calc(env(safe-area-inset-bottom, 0px) + 10px);
  right: 16px;
  font-size: 11px;
  font-weight: 600;
  color: var(--text-dim);
  opacity: 0;
  animation: fadeIn 0.5s ease 1.3s forwards;
}

.splash-out-leave-active {
  transition: opacity 0.38s cubic-bezier(0.22, 1, 0.36, 1), transform 0.38s cubic-bezier(0.22, 1, 0.36, 1);
}
.splash-out-leave-to {
  opacity: 0;
  transform: scale(1.03);
}

/* =====================================================================
   ACCUEIL, HERO, RESUME, RAILS
   ===================================================================== */
.section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 20px 0 12px;
}

.section-title {
  font-size: 19px;
  font-weight: 800;
  letter-spacing: -0.3px;
  color: var(--text);
  display: flex;
  align-items: center;
  gap: 9px;
}
.section-title svg { color: var(--accent); flex-shrink: 0; }

.section-more {
  font-size: 13px;
  font-weight: 600;
  color: var(--accent);
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 10px;
  border-radius: var(--radius-sm);
  background: var(--accent-soft);
}

.hero-spotlight {
  position: relative;
  width: 100%;
  min-height: 184px;
  border-radius: var(--radius-lg);
  overflow: hidden;
  border: 1px solid var(--border);
  box-shadow: var(--shadow-card);
  background: var(--surface);
  margin-bottom: 16px;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  padding: 18px;
  animation: ap-rise-in 420ms cubic-bezier(0.22, 1, 0.36, 1) both;
}

.hero-spotlight-bg {
  position: absolute;
  inset: 0;
  background: radial-gradient(circle at 80% 20%, var(--accent-soft), transparent 55%), linear-gradient(135deg, var(--surface-2) 0%, var(--bg) 100%);
  animation: ap-slow-pan 24s ease-in-out infinite alternate;
  z-index: 1;
}

.hero-spotlight-overlay {
  position: absolute;
  inset: 0;
  background: linear-gradient(to top, rgba(15, 25, 46, 0.88) 0%, transparent 100%);
  z-index: 2;
}

.hero-content { position: relative; z-index: 3; }

.hero-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: var(--radius-full);
  background: var(--accent-gradient);
  color: #04070D;
  font-size: 11px;
  font-weight: 800;
  text-transform: uppercase;
  margin-bottom: 8px;
}

.hero-title { font-size: 21px; font-weight: 800; color: var(--text); margin-bottom: 6px; line-height: 1.2; }
.hero-subtitle { font-size: 13px; color: var(--text-muted); margin-bottom: 14px; }

.hero-action-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 10px 18px;
  border-radius: var(--radius-full);
  background: var(--accent-gradient);
  color: #04070D;
  font-size: 14px;
  font-weight: 700;
  box-shadow: var(--accent-glow);
}

.resume-card {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 12px 14px;
  border-radius: var(--radius-md);
  background: var(--surface-card);
  border: 1px solid var(--border);
  box-shadow: var(--shadow-card);
  margin-bottom: 16px;
  cursor: pointer;
}
.resume-thumb {
  width: 68px;
  height: 48px;
  border-radius: 8px;
  background-size: cover;
  background-position: center;
  position: relative;
  overflow: hidden;
  flex-shrink: 0;
  background-color: var(--surface-2);
}
.resume-thumb .play-mini {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  background: rgba(0, 0, 0, 0.4);
  color: #fff;
}
.resume-info { flex: 1; min-width: 0; }
.resume-tag { font-size: 11px; font-weight: 700; text-transform: uppercase; color: var(--accent); }
.resume-title { font-size: 14px; font-weight: 700; color: var(--text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.resume-progress-bar { width: 100%; height: 4px; border-radius: 4px; background: var(--surface-2); margin-top: 6px; overflow: hidden; }
.resume-progress-fill { height: 100%; border-radius: 4px; background: var(--accent-gradient); }

.rail {
  display: flex;
  gap: 12px;
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: none;
  padding: 4px 0 12px;
  -webkit-overflow-scrolling: touch;
}
.rail::-webkit-scrollbar { display: none; }

.badge-pill {
  padding: 3px 8px;
  border-radius: var(--radius-full);
  font-size: 10px;
  font-weight: 700;
  text-transform: uppercase;
  background: rgba(0, 0, 0, 0.55);
  color: #FFF;
  border: 1px solid rgba(255, 255, 255, 0.15);
  white-space: nowrap;
}
.badge-pill.badge-vf { background: rgba(16, 185, 129, 0.78); border-color: rgba(110, 231, 183, 0.4); }
.badge-pill.badge-film { background: var(--accent-gradient); color: #04070D; border: none; }

.cat-pill {
  padding: 6px 14px;
  font-size: 12px;
  text-transform: none;
  background: var(--surface);
  color: var(--text-muted);
  border: 1px solid var(--border);
}
.cat-pill.on {
  background: var(--accent-gradient);
  color: #04070D;
  border-color: transparent;
  box-shadow: var(--accent-glow);
}

.anime-card {
  position: relative;
  border-radius: var(--radius-md);
  overflow: hidden;
  border: 1px solid var(--border);
  background: var(--surface);
  flex: 0 0 144px;
  width: 144px;
  cursor: pointer;
  box-shadow: var(--shadow-card);
  animation: ap-rise-in 400ms cubic-bezier(0.22, 1, 0.36, 1) both;
}
.anime-card-poster {
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 10;
  overflow: hidden;
  background-color: var(--surface-2);
}
.anime-card-poster img { width: 100%; height: 100%; object-fit: cover; display: block; }
.poster-placeholder {
  width: 100%;
  height: 100%;
  display: grid;
  place-items: center;
  color: var(--accent);
  opacity: 0.45;
}
.anime-card-body { padding: 8px 10px 10px; }
.anime-card-title { font-size: 13px; font-weight: 700; color: var(--text); line-height: 1.25; }

.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
  gap: 12px;
  width: 100%;
}

.empty-card {
  background: var(--surface-card);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  padding: 22px 16px;
  text-align: center;
  color: var(--text-muted);
  font-size: 13px;
  line-height: 1.6;
}

/* =====================================================================
   SEARCH
   ===================================================================== */
.sf { position: relative; margin-bottom: 14px; }
.sf-icon {
  position: absolute;
  left: 14px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--text-dim);
  pointer-events: none;
}
.field {
  width: 100%;
  padding: 12px 42px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  font-size: 15px;
  color: var(--text);
  transition: border-color 0.2s, box-shadow 0.2s;
}
.field::placeholder { color: var(--text-dim); }
.field:focus { border-color: var(--accent); box-shadow: var(--border-glow); }

.clr {
  position: absolute;
  right: 8px;
  top: 50%;
  transform: translateY(-50%);
  width: 34px;
  height: 34px;
  display: grid;
  place-items: center;
  color: var(--text-muted);
}

.source-chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 7px 12px;
  border-radius: var(--radius-full);
  font-size: 12px;
  font-weight: 600;
  background: var(--surface-2);
  color: var(--text-muted);
  border: 1px solid var(--border);
  white-space: nowrap;
}
.source-chip.on {
  background: var(--accent-gradient);
  color: #04070D;
  font-weight: 700;
  border-color: transparent;
  box-shadow: var(--accent-glow);
}

.sug { display: flex; flex-direction: column; gap: 6px; }
.rec {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  background: var(--surface-card);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  color: var(--text-muted);
  font-size: 14px;
  text-align: left;
}

/* =====================================================================
   SETTINGS & BUTTONS
   ===================================================================== */
.settings-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  padding: 15px;
  margin-bottom: 12px;
  box-shadow: var(--shadow-card);
  animation: ap-rise-in 400ms cubic-bezier(0.22, 1, 0.36, 1) both;
}

.set-card-head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
}
.set-card-head b, .set-row-inline b { color: var(--text); font-size: 15px; display: block; }
.set-card-head p, .set-row-inline p { font-size: 12px; color: var(--text-muted); margin-top: 2px; }
.set-icon { color: var(--accent); flex-shrink: 0; }

.set-row-inline {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.status-box {
  margin-bottom: 12px;
  font-size: 13px;
  color: var(--text-muted);
  background: var(--surface-2);
  padding: 10px 14px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
}

.theme-picker-grid {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 10px;
  margin-top: 4px;
}
.theme-swatch {
  height: 44px;
  border-radius: var(--radius-md);
  border: 2px solid transparent;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #FFF;
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.28);
}
.theme-swatch.active { border-color: #FFF; transform: scale(1.05); }

.player-action-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 9px 14px;
  border-radius: var(--radius-md);
  background: var(--surface-2);
  border: 1px solid var(--border);
  color: var(--text);
  font-size: 13px;
  font-weight: 600;
}
.player-action-chip.btn-primary-glow {
  background: var(--accent-gradient);
  color: #04070D;
  border-color: transparent;
  box-shadow: var(--accent-glow);
  font-weight: 700;
}
.player-back-btn {
  width: 36px;
  height: 36px;
  border-radius: var(--radius-full);
  background: rgba(15, 25, 46, 0.72);
  backdrop-filter: blur(10px);
  border: 1px solid var(--border);
  color: #FFF;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.notice {
  padding: 12px 14px;
  border-radius: var(--radius-md);
  border: 1px solid rgba(253, 230, 138, 0.28);
  background: rgba(253, 230, 138, 0.08);
  color: #FDE68A;
  font-size: 12px;
  line-height: 1.5;
  margin-top: 4px;
}

/* =====================================================================
   BOTTOM NAVIGATION BAR
   ===================================================================== */
#tabs.nav {
  position: fixed;
  bottom: calc(env(safe-area-inset-bottom, 0px) + 12px);
  left: 50%;
  transform: translateX(-50%);
  width: calc(100% - 24px);
  max-width: 440px;
  height: 64px;
  border-radius: 9999px;
  background: var(--surface-glass);
  backdrop-filter: blur(24px) saturate(180%);
  -webkit-backdrop-filter: blur(24px) saturate(180%);
  border: 1px solid var(--border);
  box-shadow: 0 14px 40px rgba(0, 0, 0, 0.50), 0 0 14px var(--accent-soft);
  display: flex;
  align-items: center;
  justify-content: space-evenly;
  padding: 0 4px;
  z-index: 999;
}

.nav-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  flex: 1 1 0;
  min-width: 0;
  height: 100%;
  padding: 4px 2px;
  border-radius: 9999px;
  color: var(--text-muted);
}

.nav-pill {
  display: grid;
  place-items: center;
  width: 28px;
  height: 24px;
  border-radius: 9999px;
  transition: width 220ms cubic-bezier(0.22, 1, 0.36, 1), height 220ms ease, background-color 220ms ease, transform 220ms ease;
}

.nav-item span:last-child {
  font-size: 10.5px;
  font-weight: 700;
  margin-top: 2px;
  white-space: nowrap;
}

.nav-item.on { color: var(--accent); }
.nav-item.on .nav-pill {
  width: 52px;
  height: 28px;
  background: var(--accent-soft);
  transform: translateY(-1px);
  filter: drop-shadow(0 0 8px var(--accent));
}

/* =====================================================================
   TOAST & MODALES
   ===================================================================== */
#toast {
  position: fixed;
  left: 50%;
  bottom: calc(env(safe-area-inset-bottom, 0px) + 88px);
  transform: translateX(-50%);
  background: var(--surface);
  border: 1px solid var(--border-strong);
  color: var(--text);
  padding: 10px 18px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 600;
  z-index: 1500;
  white-space: nowrap;
  box-shadow: var(--shadow-elevated);
  animation: ap-toast-in 240ms cubic-bezier(0.22, 1, 0.36, 1) both;
}

.modal-overlay {
  position: fixed;
  inset: 0;
  z-index: 2000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: rgba(0, 0, 0, 0.78);
  backdrop-filter: blur(8px);
}

.modal-box {
  width: 100%;
  max-width: 440px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  padding: 20px;
  box-shadow: var(--shadow-elevated);
  animation: ap-modal-in 260ms cubic-bezier(0.22, 1, 0.36, 1) both;
}

.modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid var(--border);
  padding-bottom: 12px;
}
.modal-title { font-size: 17px; font-weight: 800; color: var(--text); }
.modal-close {
  width: 34px; height: 34px;
  display: grid; place-items: center;
  border-radius: 50%;
  background: var(--surface-2);
  color: var(--text-muted);
}

.about-list {
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  overflow: hidden;
  background: var(--surface-2);
}
.about-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 14px;
  border-bottom: 1px solid var(--border);
  font-size: 13px;
}
.about-row:last-child { border-bottom: 0; }
.about-row span { color: var(--text-muted); }
.about-row b { color: var(--text); }

/* =====================================================================
   KEYFRAMES & MOTION DISABLED
   ===================================================================== */
@keyframes ap-rise-in {
  from { opacity: 0; transform: translateY(12px) scale(.985); }
  to   { opacity: 1; transform: translateY(0) scale(1); }
}
@keyframes ap-toast-in {
  from { opacity: 0; transform: translate(-50%, 10px); }
  to   { opacity: 1; transform: translate(-50%, 0); }
}
@keyframes ap-modal-in {
  from { opacity: 0; transform: translateY(14px) scale(.97); }
  to   { opacity: 1; transform: translateY(0) scale(1); }
}
@keyframes ap-slow-pan {
  from { transform: scale(1.02) translateX(-.5%); }
  to   { transform: scale(1.07) translateX(.5%); }
}

/* Animation d'entrée de la navbar au premier affichage */
@keyframes nav-slide-up {
  from { opacity: 0; transform: translateX(-50%) translateY(28px) scale(.93); }
  to   { opacity: 1; transform: translateX(-50%) translateY(0) scale(1); }
}
#tabs.nav {
  animation: nav-slide-up 0.52s cubic-bezier(0.22, 1, 0.36, 1) both;
}

/* nav-appear Transition */
.nav-appear-enter-active {
  transition: opacity 0.46s cubic-bezier(0.22, 1, 0.36, 1), transform 0.46s cubic-bezier(0.22, 1, 0.36, 1);
}
.nav-appear-leave-active {
  transition: opacity 0.22s ease, transform 0.22s ease;
}
.nav-appear-enter-from {
  opacity: 0;
  transform: translateX(-50%) translateY(32px) scale(.90);
}
.nav-appear-leave-to {
  opacity: 0;
  transform: translateX(-50%) translateY(20px) scale(.94);
}

/* Transition splash → app */
.splash-out-leave-active {
  transition: opacity 0.42s cubic-bezier(0.4, 0, 1, 1), transform 0.42s cubic-bezier(0.4, 0, 1, 1) !important;
}
.splash-out-leave-to {
  opacity: 0;
  transform: scale(1.06);
}

/* Transition modales */
.modal-enter-active { transition: opacity 0.22s ease, transform 0.26s cubic-bezier(0.22, 1, 0.36, 1); }
.modal-leave-active { transition: opacity 0.18s ease, transform 0.2s ease; }
.modal-enter-from, .modal-leave-to { opacity: 0; transform: scale(.96); }

/* Hover card amélioré */
.anime-card {
  transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.22s ease !important;
}
.anime-card:active {
  transform: scale(.96) !important;
  box-shadow: none !important;
}

.motion-disabled *, .motion-disabled *::before, .motion-disabled *::after {
  animation: none !important;
  transition: none !important;
}

/* Skeleton Shimmer pour le Lazy Loading */
.img-skeleton {
  background: linear-gradient(90deg, var(--surface) 25%, var(--surface-2) 50%, var(--surface) 75%);
  background-size: 200% 100%;
  animation: mp-shimmer 1.4s infinite linear;
}
@keyframes mp-shimmer {
  0%   { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}

/* Ripple effect sur boutons principaux */
.hero-action-btn {
  position: relative;
  overflow: hidden;
}
.hero-action-btn::after {
  content: '';
  position: absolute;
  inset: 0;
  background: rgba(255, 255, 255, 0.12);
  opacity: 0;
  transition: opacity 0.18s ease;
}
.hero-action-btn:active::after {
  opacity: 1;
}

/* Scroll snap pour les rails horizontaux */
.rail {
  scroll-snap-type: x mandatory;
}
.rail .anime-card {
  scroll-snap-align: start;
}
</style>
