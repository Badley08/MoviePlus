import { defineStore } from 'pinia'
import { ref } from 'vue'
import {
  getSavedSession,
  signInAccount,
  signUpAccount,
  signOutAccount,
  resetAccountPassword,
  pushCloudSync,
  pullCloudSync,
  submitAppFeedback,
} from '../services/firebase.js'

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

export const useMoviePlusStore = defineStore('movieplus', () => {
  const activeTab = ref('Accueil')
  const query = ref('')
  const splashDone = ref(false)
  const isAboutOpen = ref(false)
  const isWelcomeOpen = ref(false)
  const isFeedbackOpen = ref(false)
  const isSetupOpen = ref(false)

  // Préférences UI
  const theme = ref(localStorage.getItem('mp_theme') || 'cyber')
  const animationsEnabled = ref(localStorage.getItem('mp_animations') !== 'false')
  const quality = ref(localStorage.getItem('mp_quality') || '720p')
  const source = ref(localStorage.getItem('mp_source') || 'all')
  const lockEnabled = ref(localStorage.getItem('mp_lock') === 'true')
  const gateUnlocked = ref(localStorage.getItem('mp_lock') !== 'true')

  // Filtres UI
  const homeCategory = ref('all')
  const searchFilter = ref('all')
  const libraryTab = ref('favs')

  // Compte & Données utilisateur (DB Firestore + localStorage)
  const savedSession = getSavedSession()
  const user = ref(savedSession?.user || null)
  const avatar = ref(localStorage.getItem('mp_avatar') || 'ninja')
  const favorites = ref(readJson('mp_favorites', []))
  const history = ref(readJson('mp_history', []))
  const lastWatch = ref(readJson('mp_last_watch', null))
  const progress = ref(readJson('mp_progress', {}))

  // Navigation secondaire (Fiche & Lecteur)
  const detailItem = ref(null)
  const playerPayload = ref(null)

  // Toast global
  const toastMessage = ref('')
  let toastTimer = null
  let syncTimer = null
  let lastSyncedSnapshot = ''

  function showToast(msg) {
    toastMessage.value = msg
    if (toastTimer) clearTimeout(toastTimer)
    toastTimer = setTimeout(() => {
      toastMessage.value = ''
    }, 2600)
  }

  function scheduleCloudPush() {
    if (!user.value) return
    const payload = {
      favorites: favorites.value,
      history: history.value,
      lastWatch: lastWatch.value,
      progress: progress.value,
      avatar: avatar.value,
    }
    const snapshot = JSON.stringify(payload)
    if (snapshot === lastSyncedSnapshot) return

    clearTimeout(syncTimer)
    syncTimer = setTimeout(async () => {
      const ok = await pushCloudSync(payload)
      if (ok) lastSyncedSnapshot = snapshot
    }, 4000)
  }

  async function syncFromCloud() {
    const data = await pullCloudSync()
    if (!data) return
    if (data.avatar) {
      avatar.value = data.avatar
      localStorage.setItem('mp_avatar', data.avatar)
    }
    if (Array.isArray(data.favorites) && data.favorites.length) {
      favorites.value = data.favorites
      localStorage.setItem('mp_favorites', JSON.stringify(data.favorites))
    }
    if (Array.isArray(data.history) && data.history.length) {
      history.value = data.history
      localStorage.setItem('mp_history', JSON.stringify(data.history))
    }
    if (data.lastWatch) {
      lastWatch.value = data.lastWatch
      localStorage.setItem('mp_last_watch', JSON.stringify(data.lastWatch))
    }
    if (data.progress && typeof data.progress === 'object') {
      progress.value = { ...progress.value, ...data.progress }
      localStorage.setItem('mp_progress', JSON.stringify(progress.value))
    }
  }

  const APP_VERSION = '1.0.0'

  function maybeShowWelcomeOnce() {
    if (gateUnlocked.value && user.value && localStorage.getItem('mp_welcome_seen_version') !== APP_VERSION) {
      isWelcomeOpen.value = true
    }
  }

  async function login(email, password) {
    const logged = await signInAccount(email, password)
    user.value = logged
    await syncFromCloud()
    showToast(`Bienvenue ${logged.displayName || logged.email} !`)
    maybeShowWelcomeOnce()
  }

  async function register(email, password, displayName, chosenAvatar) {
    const created = await signUpAccount(email, password, displayName)
    user.value = created
    avatar.value = chosenAvatar || 'ninja'
    localStorage.setItem('mp_avatar', avatar.value)
    scheduleCloudPush()
    showToast('Compte créé et synchronisé !')
    maybeShowWelcomeOnce()
  }

  function logout() {
    signOutAccount()
    user.value = null
    showToast('Déconnecté.')
  }

  async function resetPassword(email) {
    await resetAccountPassword(email)
  }

  async function sendFeedback(payload) {
    await submitAppFeedback(payload)
  }

  function isFavorite(idOrTitle) {
    return favorites.value.some(f => (f.id || f.title) === idOrTitle)
  }

  function toggleFavorite(item) {
    const key = item.id || item.title
    if (isFavorite(key)) {
      favorites.value = favorites.value.filter(f => (f.id || f.title) !== key)
      showToast('Retiré des favoris')
    } else {
      favorites.value = [item, ...favorites.value]
      showToast('Ajouté aux favoris')
    }
    localStorage.setItem('mp_favorites', JSON.stringify(favorites.value))
    scheduleCloudPush()
  }

  function saveWatchProgress({ item, seasonIndex = 0, episodeIndex = 0, seconds = 0, duration = 0 }) {
    const key = item.id || item.title
    if (!key) return
    const percent = duration > 0 ? Math.min(100, Math.round((seconds / duration) * 100)) : 0
    const epKey = `${key}__s${seasonIndex}e${episodeIndex}`

    progress.value = {
      ...progress.value,
      [epKey]: { seconds, duration, percent, updatedAt: Date.now() },
    }
    localStorage.setItem('mp_progress', JSON.stringify(progress.value))

    lastWatch.value = { item, seasonIndex, episodeIndex, seconds, duration, percent, updatedAt: Date.now() }
    localStorage.setItem('mp_last_watch', JSON.stringify(lastWatch.value))

    const filteredHist = history.value.filter(h => (h.id || h.title) !== key)
    history.value = [{ ...item, updatedAt: Date.now() }, ...filteredHist].slice(0, 40)
    localStorage.setItem('mp_history', JSON.stringify(history.value))

    scheduleCloudPush()
  }

  function getEpisodeProgress(idOrTitle, seasonIndex = 0, episodeIndex = 0) {
    return progress.value[`${idOrTitle}__s${seasonIndex}e${episodeIndex}`] || null
  }

  function selectTab(tab) {
    activeTab.value = tab
    detailItem.value = null
    playerPayload.value = null
    if (tab !== 'Recherche') query.value = ''
  }

  function setTheme(newTheme) {
    theme.value = newTheme
    localStorage.setItem('mp_theme', newTheme)
    document.documentElement.setAttribute('data-theme', newTheme)
  }

  function toggleAnimations() {
    animationsEnabled.value = !animationsEnabled.value
    localStorage.setItem('mp_animations', String(animationsEnabled.value))
    showToast(`Animations ${animationsEnabled.value ? 'activées' : 'désactivées'}`)
  }

  function setQuality(q) {
    quality.value = q
    localStorage.setItem('mp_quality', q)
    showToast(`Qualité définie sur ${q}`)
  }

  function setSource(s) {
    source.value = s
    localStorage.setItem('mp_source', s)
    const labels = { all: 'Toutes', tmdb: 'Catalogue HD', cine: 'Cinéma' }
    showToast(`Source : ${labels[s] || s}`)
  }

  function toggleLock() {
    lockEnabled.value = !lockEnabled.value
    localStorage.setItem('mp_lock', String(lockEnabled.value))
    showToast(`Sécurité au lancement ${lockEnabled.value ? 'activée' : 'désactivée'}`)
  }

  function unlockGate() {
    gateUnlocked.value = true
    maybeShowWelcomeOnce()
  }

  function cleanCache() {
    history.value = []
    lastWatch.value = null
    progress.value = {}
    localStorage.removeItem('mp_history')
    localStorage.removeItem('mp_last_watch')
    localStorage.removeItem('mp_progress')
    scheduleCloudPush()
    showToast('Cache et historique nettoyés !')
  }

  function openDetail(item) {
    detailItem.value = item
  }

  function closeDetail() {
    detailItem.value = null
  }

  function openPlayer(payload) {
    playerPayload.value = payload
  }

  function closePlayer() {
    playerPayload.value = null
  }

  function openAbout() {
    isAboutOpen.value = true
  }

  function closeAbout() {
    isAboutOpen.value = false
  }

  function openWelcome() {
    isWelcomeOpen.value = true
  }

  function closeWelcome() {
    isWelcomeOpen.value = false
    localStorage.setItem('mp_welcome_seen_version', APP_VERSION)
  }

  function dismissSplash() {
    if (splashDone.value) return
    splashDone.value = true
    maybeShowWelcomeOnce()
  }

  return {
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
    avatar,
    favorites,
    history,
    lastWatch,
    progress,
    detailItem,
    playerPayload,
    toastMessage,
    showToast,
    login,
    register,
    logout,
    resetPassword,
    sendFeedback,
    syncFromCloud,
    isFavorite,
    toggleFavorite,
    saveWatchProgress,
    getEpisodeProgress,
    selectTab,
    setTheme,
    toggleAnimations,
    setQuality,
    setSource,
    toggleLock,
    unlockGate,
    cleanCache,
    openDetail,
    closeDetail,
    openPlayer,
    closePlayer,
    openAbout,
    closeAbout,
    openWelcome,
    closeWelcome,
    dismissSplash,
  }
})
