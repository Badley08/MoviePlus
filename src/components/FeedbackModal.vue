<script setup>
import { ref } from 'vue'
import { useMoviePlusStore } from '../stores/movieplus.js'

const props = defineProps({
  version: { type: String, default: '1.0.0' },
})
const emit = defineEmits(['close'])

const store = useMoviePlusStore()
const rating = ref(0)
const feeling = ref('')
const comment = ref('')
const error = ref('')
const sending = ref(false)

async function submit() {
  error.value = ''
  if (!store.user) {
    error.value = 'Connecte-toi d’abord dans les paramètres pour envoyer ton avis.'
    return
  }
  if (!rating.value) {
    error.value = 'Choisis une note de 1 à 10.'
    return
  }
  if (!feeling.value) {
    error.value = 'Choisis ton ressenti.'
    return
  }
  sending.value = true
  try {
    await store.sendFeedback({
      rating: rating.value,
      feeling: feeling.value,
      comment: comment.value,
      version: props.version,
    })
    store.showToast('Merci pour ton avis !')
    emit('close')
  } catch (err) {
    error.value = err.message || 'Impossible d’envoyer ton avis.'
  } finally {
    sending.value = false
  }
}
</script>

<template>
  <div class="modal-overlay" @click.self="emit('close')">
    <form class="modal-box" @submit.prevent="submit" style="max-height:88dvh;overflow-y:auto;">
      <div class="modal-header">
        <span class="modal-title">Ton avis compte</span>
        <button type="button" class="modal-close" @click="emit('close')" aria-label="Fermer">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6 6 18M6 6l12 12"/></svg>
        </button>
      </div>

      <p style="font-size:13px;color:var(--text-muted);margin:12px 0 16px;">
        Comment trouves-tu MoviePlus ? Ta note est enregistrée sur ton compte pour améliorer l’application.
      </p>

      <label class="fb-label">Quelle note donnerais-tu à l’application ?</label>
      <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:8px;margin-bottom:16px;">
        <button
          v-for="n in 10"
          :key="n"
          type="button"
          class="player-action-chip"
          :class="{ 'btn-primary-glow': rating === n }"
          @click="rating = n"
          style="justify-content:center;padding:8px 4px;"
        >
          {{ n }}
        </button>
      </div>

      <label class="fb-label" for="fb-feeling">Comment te sens-tu avec l’application ?</label>
      <select id="fb-feeling" v-model="feeling" class="field" required style="margin-bottom:14px;padding:11px 14px;">
        <option value="">Choisir une réponse</option>
        <option value="satisfied">Très bien, je suis satisfait(e)</option>
        <option value="okay">Bien, avec quelques améliorations possibles</option>
        <option value="frustrated">Frustré(e) par certains problèmes</option>
        <option value="confused">J’ai du mal à m’y retrouver</option>
      </select>

      <label class="fb-label" for="fb-comment">Que devrait-on améliorer ? (facultatif)</label>
      <textarea
        id="fb-comment"
        v-model="comment"
        class="field"
        maxlength="1000"
        rows="3"
        placeholder="Écris ton commentaire ici..."
        style="resize:vertical;margin-bottom:10px;padding:11px 14px;"
      ></textarea>

      <p v-if="error" role="alert" style="color:var(--danger);font-size:13px;margin-bottom:10px;">{{ error }}</p>

      <div style="display:flex;gap:8px;">
        <button type="button" class="player-action-chip" @click="emit('close')" style="flex:1;justify-content:center;">Plus tard</button>
        <button type="submit" class="hero-action-btn" :disabled="sending" style="flex:1;justify-content:center;">
          {{ sending ? 'Envoi...' : 'Envoyer mon avis' }}
        </button>
      </div>
    </form>
  </div>
</template>

<style scoped>
.fb-label {
  display: block;
  font-size: 13px;
  font-weight: 700;
  color: var(--text);
  margin-bottom: 8px;
}
</style>
