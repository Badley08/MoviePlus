/**
 * firebase.js — Authentification REST, Synchronisation Cloud Firestore & Avis (MoviePlus)
 * Projet : movieplus-69bbd
 */

const FIREBASE_CONFIG = Object.freeze({
  apiKey:      import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain:  import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId:   import.meta.env.VITE_FIREBASE_PROJECT_ID,
})

const SESSION_KEY = 'mp_firebase_session_v1'
const API_BASE = 'https://identitytoolkit.googleapis.com/v1'
const TOKEN_URL = 'https://securetoken.googleapis.com/v1/token'

// ── Logger interne (préfixe clair dans la console) ──────────────────────────
const log  = (...a) => console.log( '%c[MoviePlus]', 'color:#7DD3FC;font-weight:700', ...a)
const warn = (...a) => console.warn('%c[MoviePlus]', 'color:#FDE68A;font-weight:700', ...a)
const err  = (...a) => console.error('%c[MoviePlus]', 'color:#FCA5A5;font-weight:700', ...a)

function authError(code) {
  const normalizedCode = String(code || '').split(':')[0]
  const messages = {
    EMAIL_EXISTS:                 'Cette adresse e-mail possède déjà un compte. Connecte-toi plutôt.',
    INVALID_EMAIL:                'Cette adresse e-mail est invalide.',
    WEAK_PASSWORD:                'Choisis un mot de passe d\'au moins 8 caractères.',
    EMAIL_NOT_FOUND:              'Aucun compte ne correspond à cette adresse e-mail.',
    INVALID_PASSWORD:             'Adresse e-mail ou mot de passe incorrect.',
    INVALID_LOGIN_CREDENTIALS:    'Adresse e-mail ou mot de passe incorrect.',
    USER_DISABLED:                'Ce compte est désactivé.',
    TOO_MANY_ATTEMPTS_TRY_LATER:  'Trop de tentatives. Réessaie plus tard.',
  }
  return messages[normalizedCode] || 'Impossible de contacter le service de comptes. Réessaie plus tard.'
}

async function authRequest(url, body, contentType = 'application/json') {
  let response
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': contentType },
      body: contentType === 'application/json' ? JSON.stringify(body) : body,
    })
  } catch (e) {
    err('Auth réseau KO :', e.message)
    throw new Error('Connexion au service de comptes impossible. Vérifie ta connexion.')
  }
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    err('Auth HTTP', response.status, data?.error?.message)
    throw new Error(authError(data?.error?.message))
  }
  return data
}

export function getSavedSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return parsed?.user?.email && parsed?.refreshToken ? parsed : null
  } catch {
    localStorage.removeItem(SESSION_KEY)
    return null
  }
}

function saveSession(data, user, previous = {}) {
  const idToken    = data.idToken    || data.id_token     || previous.idToken    || ''
  const refreshToken = data.refreshToken || data.refresh_token || previous.refreshToken || ''
  const expiresIn  = Number(data.expiresIn || data.expires_in || 3600)
  const session = { idToken, refreshToken, expiresAt: Date.now() + expiresIn * 1000, user }
  localStorage.setItem(SESSION_KEY, JSON.stringify(session))
  return session
}

export async function getValidIdToken() {
  const session = getSavedSession()
  if (!session) throw new Error('Non connecté.')
  if (session.idToken && session.expiresAt && Date.now() < session.expiresAt - 60000) {
    return session.idToken
  }
  log('Token expiré — rafraîchissement...')
  const body = new URLSearchParams({
    grant_type:    'refresh_token',
    refresh_token: session.refreshToken,
  }).toString()
  const refreshed = await authRequest(
    `${TOKEN_URL}?key=${encodeURIComponent(FIREBASE_CONFIG.apiKey)}`,
    body,
    'application/x-www-form-urlencoded'
  )
  const updated = saveSession(refreshed, session.user, session)
  log('Token rafraîchi OK')
  return updated.idToken
}

export async function signUpAccount(email, password, displayName) {
  log('Inscription :', email)
  const data = await authRequest(
    `${API_BASE}/accounts:signUp?key=${encodeURIComponent(FIREBASE_CONFIG.apiKey)}`,
    { email, password, returnSecureToken: true }
  )
  const user = { uid: data.localId || '', email: data.email || email, displayName: displayName || '' }
  saveSession(data, user)
  if (displayName) {
    await authRequest(
      `${API_BASE}/accounts:update?key=${encodeURIComponent(FIREBASE_CONFIG.apiKey)}`,
      { idToken: data.idToken, displayName, returnSecureToken: true }
    ).catch(e => warn('displayName update KO :', e.message))
  }
  log('Compte créé ✓', user.uid)
  return user
}

export async function signInAccount(email, password) {
  log('Connexion :', email)
  const data = await authRequest(
    `${API_BASE}/accounts:signInWithPassword?key=${encodeURIComponent(FIREBASE_CONFIG.apiKey)}`,
    { email, password, returnSecureToken: true }
  )
  const user = { uid: data.localId || '', email: data.email || email, displayName: data.displayName || '' }
  saveSession(data, user)
  log('Connexion OK ✓', user.uid)
  return user
}

export function signOutAccount() {
  localStorage.removeItem(SESSION_KEY)
  log('Déconnexion locale OK')
}

export async function resetAccountPassword(email) {
  log('Reset password :', email)
  await authRequest(
    `${API_BASE}/accounts:sendOobCode?key=${encodeURIComponent(FIREBASE_CONFIG.apiKey)}`,
    { requestType: 'PASSWORD_RESET', email }
  )
  log('E-mail de réinitialisation envoyé')
}

function getSyncDocUrl(uid) {
  const p = encodeURIComponent(FIREBASE_CONFIG.projectId)
  const u = encodeURIComponent(uid)
  return `https://firestore.googleapis.com/v1/projects/${p}/databases/(default)/documents/movieplus_sync/${u}`
}

let cloudSyncDisabled = false

export async function pushCloudSync({ favorites, history, lastWatch, progress, avatar }) {
  if (cloudSyncDisabled) return false
  const session = getSavedSession()
  if (!session?.user?.uid) return false
  try {
    const token = await getValidIdToken()
    const url   = getSyncDocUrl(session.user.uid)
    const fields = {
      uid:          { stringValue: session.user.uid },
      email:        { stringValue: session.user.email || '' },
      avatar:       { stringValue: avatar || 'ninja' },
      favoritesJson:{ stringValue: JSON.stringify(favorites || []) },
      historyJson:  { stringValue: JSON.stringify(history   || []) },
      lastWatchJson:{ stringValue: JSON.stringify(lastWatch  || null) },
      progressJson: { stringValue: JSON.stringify(progress   || {}) },
      updatedAt:    { integerValue: String(Date.now()) },
    }
    const res = await fetch(url, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ fields }),
    })
    if (res.status === 403) {
      warn('Cloud sync PATCH 403 — sync désactivé (vérifie les règles Firestore)')
      cloudSyncDisabled = true
      return false
    }
    if (!res.ok) {
      warn('Cloud sync PATCH', res.status)
      return false
    }
    log('Cloud sync PUSH OK ✓')
    return true
  } catch (e) {
    warn('Cloud sync PUSH erreur réseau :', e.message)
    return false
  }
}

export async function pullCloudSync() {
  if (cloudSyncDisabled) return null
  const session = getSavedSession()
  if (!session?.user?.uid) return null
  try {
    const token = await getValidIdToken()
    const res   = await fetch(getSyncDocUrl(session.user.uid), {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    })
    if (res.status === 403) {
      warn('Cloud sync GET 403 — sync désactivé (vérifie les règles Firestore)')
      cloudSyncDisabled = true
      return null
    }
    if (res.status === 404) {
      log('Cloud sync GET 404 — aucun document existant (premier lancement)')
      return null
    }
    if (!res.ok) {
      warn('Cloud sync GET', res.status)
      return null
    }
    const doc = await res.json()
    const f   = doc.fields || {}
    log('Cloud sync PULL OK ✓')
    return {
      avatar:    f.avatar?.stringValue    || 'ninja',
      favorites: f.favoritesJson?.stringValue  ? JSON.parse(f.favoritesJson.stringValue)  : [],
      history:   f.historyJson?.stringValue    ? JSON.parse(f.historyJson.stringValue)    : [],
      lastWatch: f.lastWatchJson?.stringValue  ? JSON.parse(f.lastWatchJson.stringValue)  : null,
      progress:  f.progressJson?.stringValue   ? JSON.parse(f.progressJson.stringValue)   : {},
    }
  } catch (e) {
    warn('Cloud sync PULL erreur réseau :', e.message)
    return null
  }
}

export async function submitAppFeedback({ rating, feeling, comment, version }) {
  const session = getSavedSession()
  if (!session?.user?.uid) throw new Error('Connecte-toi avant d\'envoyer ton avis.')
  const token = await getValidIdToken()
  const p = encodeURIComponent(FIREBASE_CONFIG.projectId)
  const documentId = `mp_${session.user.uid}_${version}`
  const url = `https://firestore.googleapis.com/v1/projects/${p}/databases/(default)/documents:commit`

  log('Envoi avis v', version, '— note :', rating)
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      writes: [{
        update: {
          name: `projects/${FIREBASE_CONFIG.projectId}/databases/(default)/documents/feedback/${documentId}`,
          fields: {
            app:        { stringValue: 'movieplus' },
            uid:        { stringValue: session.user.uid },
            rating:     { integerValue: String(rating) },
            feeling:    { stringValue: feeling },
            comment:    { stringValue: String(comment || '').trim().slice(0, 1000) },
            appVersion: { stringValue: version },
          },
        },
        updateTransforms: [{
          fieldPath: 'createdAt',
          setToServerValue: 'REQUEST_TIME',
        }],
      }],
    }),
  })
  if (!res.ok) {
    err('Feedback POST', res.status)
    throw new Error('Impossible d\'enregistrer ton avis pour le moment.')
  }
  log('Feedback envoyé ✓')
  return true
}
