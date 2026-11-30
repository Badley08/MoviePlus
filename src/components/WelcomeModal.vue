<script setup>
const emit = defineEmits(['close'])
</script>

<template>
  <div class="modal-overlay" @click.self="emit('close')">
    <div class="modal-box" role="dialog" aria-modal="true" aria-label="Bienvenue sur MoviePlus v1.0.0">
      <div class="modal-header">
        <div style="display:flex;align-items:center;gap:10px;">
          <div class="brand-icon" style="width:36px;height:36px;border-radius:10px;">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/></svg>
          </div>
          <div>
            <b style="font-size:16px;color:var(--text);">Bienvenue sur MoviePlus v1.0.0</b>
            <p style="font-size:11px;color:var(--accent);">Ce qu’inclut cette première version</p>
          </div>
        </div>
        <button type="button" class="modal-close" @click="emit('close')" aria-label="Fermer">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6 6 18M6 6l12 12"/></svg>
        </button>
      </div>

      <div style="font-size:13px;line-height:1.55;color:var(--text-muted);display:flex;flex-direction:column;gap:11px;margin:14px 0;">
        <div class="welcome-item">
          <span class="badge-pill badge-film" style="flex-shrink:0;">COMPTES</span>
          <span>Création et connexion à un compte cloud pour sauvegarder tes favoris, ton historique, où tu t’es arrêté et tes avis.</span>
        </div>
        <div class="welcome-item">
          <span class="badge-pill badge-vf" style="flex-shrink:0;">LECTEUR</span>
          <span>Lecteur vidéo customisé avec vitesse variable, saut ±10s, ratio ajustable, plein écran cinéma et reprise automatique.</span>
        </div>
        <div class="welcome-item">
          <span class="badge-pill" style="background:var(--accent-soft);color:var(--accent);border-color:var(--border);flex-shrink:0;">DESIGN</span>
          <span>Interface inspirée d’AnimePlus avec 5 palettes de couleurs douces, animations fluides et accès sécurisé par code.</span>
        </div>
        <div class="welcome-item">
          <span class="badge-pill" style="background:var(--surface-2);color:var(--text);flex-shrink:0;">BONUS</span>
          <span>Mises à jour intégrées et téléchargement direct d’AnimePlus depuis les paramètres.</span>
        </div>
      </div>

      <button class="hero-action-btn" type="button" @click="emit('close')" style="width:100%;justify-content:center;">
        Découvrir l’application
      </button>
    </div>
  </div>
</template>

<style scoped>
.welcome-item {
  display: flex;
  gap: 10px;
  align-items: flex-start;
}
</style>
