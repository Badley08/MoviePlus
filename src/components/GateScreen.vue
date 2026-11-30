<script setup>
import { ref } from 'vue'
import { verifyAccessCode } from '../services/gate.js'

const emit = defineEmits(['unlocked'])

const code = ref('')
const showPw = ref(false)
const error = ref('')
const success = ref(false)
const checking = ref(false)

async function submitGate() {
  if (checking.value || success.value) return
  error.value = ''
  if (!code.value.trim()) {
    error.value = 'Entre le code d’accès pour continuer.'
    return
  }
  checking.value = true
  try {
    const ok = await verifyAccessCode(code.value)
    if (ok) {
      success.value = true
      setTimeout(() => emit('unlocked'), 550)
    } else {
      error.value = 'Code d’accès incorrect.'
    }
  } finally {
    checking.value = false
  }
}
</script>

<template>
  <section class="v on" id="gate">
    <div style="text-align:center;margin:auto 0;max-width:380px;width:100%;align-self:center;">
      <div class="brand-icon" style="width:64px;height:64px;border-radius:18px;margin:0 auto 16px;">
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
      </div>
      <h2 style="font-size:24px;font-weight:800;color:var(--text);">Application Protégée</h2>
      <p style="color:var(--text-muted);font-size:13px;margin-top:6px;margin-bottom:24px;">
        Entre le code d’accès pour déverrouiller MoviePlus.
      </p>

      <form @submit.prevent="submitGate" autocomplete="off">
        <div style="position:relative;margin-bottom:14px;">
          <input
            class="field"
            v-model="code"
            :type="showPw ? 'text' : 'password'"
            placeholder="Code d’accès"
            aria-label="Code d’accès"
            required
            style="padding-left:42px;padding-right:42px;"
          />
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="position:absolute;left:14px;top:50%;transform:translateY(-50%);color:var(--text-dim);pointer-events:none;"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
          <button
            type="button"
            @click="showPw = !showPw"
            style="position:absolute;right:12px;top:50%;transform:translateY(-50%);color:var(--text-dim);padding:4px;"
            aria-label="Afficher le code"
          >
            <svg v-if="!showPw" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
            <svg v-else width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>
          </button>
        </div>

        <p v-if="error" role="alert" style="color:var(--danger);font-size:13px;min-height:20px;margin-bottom:10px;">
          {{ error }}
        </p>

        <button class="hero-action-btn" type="submit" :disabled="checking" style="width:100%;justify-content:center;padding:14px;">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><polyline points="10 17 15 12 10 7"/><line x1="15" y1="12" x2="3" y2="12"/></svg>
          {{ checking ? 'Vérification...' : 'Déverrouiller' }}
        </button>
      </form>

      <div v-if="success" style="margin-top:16px;color:var(--success);font-weight:700;display:flex;align-items:center;justify-content:center;gap:8px;">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
        Accès autorisé !
      </div>
    </div>
  </section>
</template>
