<script setup>
import { ref } from 'vue'
import { useMoviePlusStore } from '../stores/movieplus.js'

const store = useMoviePlusStore()
const props = defineProps({
  required: { type: Boolean, default: false },
})
const emit = defineEmits(['close'])

const isLogin = ref(true)
const step = ref(1)
const email = ref('')
const displayName = ref('')
const password = ref('')
const passwordConfirm = ref('')
const selectedAvatar = ref(store.avatar || 'ninja')
const error = ref('')
const info = ref('')
const loading = ref(false)

const avatars = [
  { id: 'ninja', label: 'Ninja' },
  { id: 'astronaut', label: 'Astro' },
  { id: 'crown', label: 'Roi' },
  { id: 'film', label: 'Ciné' },
  { id: 'bolt', label: 'Éclair' },
  { id: 'star', label: 'Étoile' },
  { id: 'fire', label: 'Flamme' },
  { id: 'ghost', label: 'Spectre' },
]

function toggleMode() {
  isLogin.value = !isLogin.value
  step.value = 1
  error.value = ''
  info.value = ''
}

function nextStep() {
  error.value = ''
  if (step.value === 1) {
    if (!email.value.includes('@')) {
      error.value = 'Entre une adresse e-mail valide.'
      return
    }
    if (!isLogin.value && displayName.value.trim().length < 2) {
      error.value = 'Choisis un nom d’utilisateur (2 caractères min).'
      return
    }
    step.value = 2
  } else if (step.value === 2) {
    if (password.value.length < 8) {
      error.value = 'Mot de passe de 8 caractères minimum.'
      return
    }
    if (!isLogin.value && password.value !== passwordConfirm.value) {
      error.value = 'Les mots de passe ne correspondent pas.'
      return
    }
    step.value = 3
  }
}

async function handleSubmit() {
  error.value = ''
  info.value = ''
  if (!email.value.includes('@')) {
    error.value = 'Entre une adresse e-mail valide.'
    return
  }
  if (password.value.length < 8) {
    error.value = 'Mot de passe de 8 caractères minimum.'
    return
  }

  loading.value = true
  try {
    if (isLogin.value) {
      await store.login(email.value.trim(), password.value)
    } else {
      await store.register(email.value.trim(), password.value, displayName.value.trim(), selectedAvatar.value)
    }
    emit('close')
  } catch (err) {
    error.value = err.message || 'Erreur lors de la connexion.'
  } finally {
    loading.value = false
  }
}

async function handleReset() {
  error.value = ''
  info.value = ''
  if (!email.value.includes('@')) {
    error.value = 'Entre d’abord ton adresse e-mail.'
    return
  }
  loading.value = true
  try {
    await store.resetPassword(email.value.trim())
    info.value = 'E-mail de réinitialisation envoyé !'
  } catch (err) {
    error.value = err.message
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <section class="v on" id="setup">
    <div style="text-align:center;margin-bottom:18px;">
      <div class="brand-icon" style="width:52px;height:52px;margin:0 auto 10px;">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
      </div>
      <h1 style="font-size:24px;font-weight:800;color:var(--text);">
        {{ isLogin ? 'Connexion' : 'Créer mon compte' }}
      </h1>
      <p style="color:var(--text-muted);font-size:13px;margin-top:4px;">
        Synchronise ta progression, tes favoris et tes avis sur tes appareils.
      </p>
    </div>

    <form @submit.prevent="handleSubmit" style="max-width:440px;width:100%;margin:0 auto;" novalidate>
      <div v-if="!isLogin" style="margin-bottom:16px;">
        <div style="font-size:12px;color:var(--text-muted);margin-bottom:8px;">Étape {{ step }} sur 3</div>
        <div style="height:4px;background:var(--surface-2);border-radius:4px;overflow:hidden;">
          <div :style="{ width: `${(step / 3) * 100}%` }" style="height:100%;background:var(--accent-gradient);transition:width .25s ease;"></div>
        </div>
      </div>

      <!-- Mode Connexion ou Étape 1 -->
      <div v-if="isLogin || step === 1">
        <label class="field-label">Adresse e-mail</label>
        <input class="field" v-model="email" type="email" placeholder="nom@exemple.com" required style="margin-bottom:14px;">

        <template v-if="!isLogin">
          <label class="field-label">Nom d’utilisateur</label>
          <input class="field" v-model="displayName" type="text" maxlength="24" placeholder="Ex: CinePrime" required style="margin-bottom:14px;">
        </template>
      </div>

      <!-- Mot de passe (Connexion ou Étape 2) -->
      <div v-if="isLogin || step === 2">
        <label class="field-label">Mot de passe</label>
        <input class="field" v-model="password" type="password" minlength="8" placeholder="8 caractères minimum" required style="margin-bottom:14px;">

        <template v-if="!isLogin">
          <label class="field-label">Confirmer le mot de passe</label>
          <input class="field" v-model="passwordConfirm" type="password" minlength="8" placeholder="Répète ton mot de passe" required style="margin-bottom:14px;">
        </template>
      </div>

      <!-- Étape 3 : Emblème avec vrais logos SVG -->
      <div v-if="!isLogin && step === 3">
        <label class="field-label">Choisis ton emblème</label>
        <div class="avatar-grid">
          <button
            v-for="av in avatars"
            :key="av.id"
            type="button"
            class="avatar-option"
            :class="{ selected: selectedAvatar === av.id }"
            :title="av.label"
            :aria-label="av.label"
            @click="selectedAvatar = av.id"
          >
            <!-- Ninja / Masque -->
            <svg v-if="av.id === 'ninja'" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a9 9 0 0 0-9 9v3a3 3 0 0 0 3 3h12a3 3 0 0 0 3-3v-3a9 9 0 0 0-9-9Z"/><path d="M5 10h14"/><circle cx="9" cy="12" r="1" fill="currentColor"/><circle cx="15" cy="12" r="1" fill="currentColor"/></svg>
            <!-- Astronaute -->
            <svg v-else-if="av.id === 'astronaut'" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="10" r="6"/><rect x="8" y="8" width="8" height="4" rx="2"/><path d="M6 21v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2"/></svg>
            <!-- Couronne -->
            <svg v-else-if="av.id === 'crown'" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m2 4 3 12h14l3-12-6 7-4-7-4 7-6-7zm3 16h14"/></svg>
            <!-- Cinéma / Clap -->
            <svg v-else-if="av.id === 'film'" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m10 9 5 3-5 3V9z"/></svg>
            <!-- Éclair -->
            <svg v-else-if="av.id === 'bolt'" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
            <!-- Étoile -->
            <svg v-else-if="av.id === 'star'" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
            <!-- Flamme -->
            <svg v-else-if="av.id === 'fire'" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>
            <!-- Spectre -->
            <svg v-else width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 10h.01M15 10h.01M12 2a8 8 0 0 0-8 8v12l3-3 2.5 2.5L12 19l2.5 2.5L17 19l3 3V10a8 8 0 0 0-8-8z"/></svg>
          </button>
        </div>
      </div>

      <p v-if="error" role="alert" style="color:var(--danger);font-size:13px;margin-bottom:10px;">{{ error }}</p>
      <p v-if="info" role="status" style="color:var(--success);font-size:13px;margin-bottom:10px;">{{ info }}</p>

      <div v-if="!isLogin && step < 3" style="display:flex;gap:8px;margin-bottom:10px;">
        <button v-if="step > 1" type="button" class="player-action-chip" @click="step--" style="flex:1;justify-content:center;">Retour</button>
        <button type="button" class="hero-action-btn" @click="nextStep" style="flex:1;justify-content:center;">Continuer</button>
      </div>

      <button
        v-if="isLogin || step === 3"
        class="hero-action-btn"
        type="submit"
        :disabled="loading"
        style="width:100%;justify-content:center;padding:13px;"
      >
        {{ loading ? 'Chargement...' : (isLogin ? 'Me connecter' : 'Créer mon compte') }}
      </button>

      <button type="button" @click="toggleMode" style="width:100%;text-align:center;color:var(--accent);font-size:13px;margin-top:14px;">
        {{ isLogin ? 'Pas encore de compte ? Créer un compte' : 'J’ai déjà un compte — Me connecter' }}
      </button>

      <button v-if="isLogin" type="button" @click="handleReset" style="width:100%;text-align:center;color:var(--text-muted);font-size:13px;margin-top:10px;">
        Mot de passe oublié ?
      </button>

      <button v-if="!required" type="button" @click="emit('close')" style="width:100%;text-align:center;color:var(--text-dim);font-size:13px;margin-top:12px;">
        Annuler et revenir
      </button>
    </form>
  </section>
</template>

<style scoped>
.field-label {
  font-size: 12px;
  font-weight: 700;
  color: var(--accent);
  text-transform: uppercase;
  letter-spacing: 0.5px;
  display: block;
  margin-bottom: 6px;
}
.avatar-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
  margin: 8px 0 18px;
}
.avatar-option {
  height: 48px;
  border-radius: var(--radius-md);
  background: var(--surface-2);
  border: 1.5px solid var(--border);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-muted);
}
.avatar-option.selected {
  border-color: var(--accent);
  color: var(--accent);
  background: var(--accent-soft);
  box-shadow: var(--border-glow);
}
</style>
