<script setup>
import { computed, ref, watch, onMounted } from 'vue'
import { useMoviePlusStore } from '../stores/movieplus.js'
import { buildStreams, buildDpstreamStreams } from '../services/movies.js'

const props = defineProps({
  item: { type: Object, required: true },
})
const emit = defineEmits(['back', 'play'])

const store = useMoviePlusStore()
const fullItem = ref(props.item)
const loadingDetail = ref(false)
const selectedSeasonIdx = ref(0)

async function loadFullDetail() {
  loadingDetail.value = true
  fullItem.value = { ...props.item }
  try {
    const item = props.item
    if (item.seasons && item.seasons.length) {
      // Déjà enrichi
      fullItem.value = item
      return
    }

    // ── Cas 1 : item dpstream.skin (a dpstreamUrl) ───────────────────────────
    if (item.dpstreamUrl) {
      const streams = await buildDpstreamStreams(item.dpstreamUrl)
      const episodeStreams = streams.length
        ? streams
        : [{ label: 'Lien direct', type: 'iframe', url: item.dpstreamUrl }]

      if (item.mediaType === 'tv') {
        fullItem.value = {
          ...item,
          seasons: [
            {
              seasonNumber: 1,
              name: 'Saison 1',
              episodes: [
                { episodeNumber: 1, title: 'Épisode 1', streams: episodeStreams },
              ],
            },
          ],
        }
      } else {
        fullItem.value = {
          ...item,
          seasons: [
            {
              seasonNumber: 1,
              name: 'Film complet',
              episodes: [
                { episodeNumber: 1, title: item.title, streams: episodeStreams },
              ],
            },
          ],
        }
      }
      return
    }

    // ── Cas 2 : item avec tmdbId (fallback embed classique) ──────────────────
    const tmdbId = item.tmdbId
    if (!tmdbId) {
      fullItem.value = { ...item, seasons: [] }
      return
    }
    const mediaType = item.mediaType || 'movie'
    if (mediaType === 'tv') {
      fullItem.value = {
        ...item,
        seasons: [
          {
            seasonNumber: 1,
            name: 'Saison 1',
            episodes: Array.from({ length: 12 }, (_, idx) => ({
              episodeNumber: idx + 1,
              title: `Épisode ${idx + 1}`,
              streams: buildStreams(tmdbId, 'tv', 1, idx + 1),
            })),
          },
        ],
      }
    } else {
      fullItem.value = {
        ...item,
        seasons: [
          {
            seasonNumber: 1,
            name: 'Film complet',
            episodes: [
              { episodeNumber: 1, title: item.title, streams: buildStreams(tmdbId, 'movie') },
            ],
          },
        ],
      }
    }
  } catch (e) {
    console.warn('[MoviePlus] loadFullDetail erreur:', e.message)
    fullItem.value = { ...props.item, seasons: [] }
  } finally {
    loadingDetail.value = false
  }
}

onMounted(loadFullDetail)
watch(() => props.item, loadFullDetail)

const isFav = computed(() => store.isFavorite(fullItem.value.id || fullItem.value.title))
const seasons = computed(() => fullItem.value.seasons || [])
const currentEpisodes = computed(() => seasons.value[selectedSeasonIdx.value]?.episodes || [])

function playEpisode(ep, epIdx) {
  emit('play', {
    item: fullItem.value,
    seasonIndex: selectedSeasonIdx.value,
    episodeIndex: epIdx,
    episode: ep,
    episodes: currentEpisodes.value,
  })
}
</script>

<template>
  <section class="v on" id="det" style="padding-top:0;padding-left:0;padding-right:0;">
    <div class="detail-hero">
      <div
        class="detail-hero-backdrop"
        :style="fullItem.backdrop || fullItem.poster ? { backgroundImage: `url('${fullItem.backdrop || fullItem.poster}')` } : {}"
      ></div>
      <div class="detail-hero-overlay"></div>

      <button
        type="button"
        class="player-back-btn"
        @click="emit('back')"
        aria-label="Retour"
        style="position:absolute;top:calc(env(safe-area-inset-top, 0px) + 12px);left:14px;z-index:10;"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="m15 18-6-6 6-6"/></svg>
      </button>

      <div class="detail-hero-body">
        <div class="detail-poster-wrap">
          <img v-if="fullItem.poster" :src="fullItem.poster" :alt="fullItem.title" loading="lazy" decoding="async">
          <div v-else class="poster-placeholder" style="height:100%;">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="2" y="2" width="20" height="20" rx="4"/><path d="m10 8 6 4-6 4V8z"/></svg>
          </div>
        </div>
        <div class="detail-info">
          <div style="display:flex;gap:6px;margin-bottom:6px;flex-wrap:wrap;">
            <span v-if="fullItem.lang" class="badge-pill badge-vf">{{ fullItem.lang }}</span>
            <span v-if="fullItem.year" class="badge-pill">{{ fullItem.year }}</span>
          </div>
          <h1 class="detail-title">{{ fullItem.title }}</h1>
          <div class="detail-meta">
            <span v-if="fullItem.rating">★ <b>{{ fullItem.rating }}</b>/10</span>
            <span v-if="fullItem.type">{{ fullItem.type }}</span>
            <span v-if="fullItem.duration">{{ fullItem.duration }}</span>
          </div>
          <div class="detail-actions">
            <button
              type="button"
              class="hero-action-btn"
              :disabled="!currentEpisodes.length"
              @click="playEpisode(currentEpisodes[0], 0)"
              style="padding:8px 16px;font-size:13px;"
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"/></svg>
              Regarder
            </button>
            <button
              type="button"
              class="player-action-chip"
              :class="{ 'btn-primary-glow': isFav }"
              @click="store.toggleFavorite(fullItem)"
              style="padding:8px 14px;"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" :fill="isFav ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="2"><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/></svg>
              <span>{{ isFav ? 'Enregistré' : 'Favoris' }}</span>
            </button>
          </div>
        </div>
      </div>
    </div>

    <div class="detail-body-container">
      <div class="section-title" style="margin-bottom:10px;font-size:17px;">
        <span>Synopsis</span>
      </div>
      <div class="detail-synopsis">
        {{ fullItem.synopsis || 'Aucun synopsis disponible pour le moment.' }}
      </div>

      <div v-if="fullItem.genres?.length" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:20px;">
        <span v-for="g in fullItem.genres" :key="g" class="badge-pill" style="padding:5px 10px;font-size:11px;">{{ g }}</span>
      </div>

      <div v-if="seasons.length > 1" class="season-tabs">
        <button
          v-for="(s, idx) in seasons"
          :key="s.name"
          type="button"
          class="season-tab"
          :class="{ active: selectedSeasonIdx === idx }"
          @click="selectedSeasonIdx = idx"
        >
          {{ s.name }}
        </button>
      </div>

      <div class="section-header" style="margin-top:8px;">
        <div class="section-title" style="font-size:17px;">
          <span>{{ seasons.length > 1 ? 'Épisodes' : 'Lecture' }}</span>
        </div>
      </div>

      <div v-if="loadingDetail" class="empty-card">
        Chargement des sources...
      </div>
      <div v-else-if="currentEpisodes.length">
        <div
          v-for="(ep, idx) in currentEpisodes"
          :key="idx"
          class="episode-card"
          @click="playEpisode(ep, idx)"
        >
          <div class="episode-number-badge">{{ idx + 1 }}</div>
          <div class="episode-info">
            <div class="episode-title">{{ ep.title || `Épisode ${idx + 1}` }}</div>
            <div v-if="ep.duration" class="episode-duration">{{ ep.duration }}</div>
          </div>
          <div class="episode-play-icon">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"/></svg>
          </div>
        </div>
      </div>
      <div v-else class="empty-card">
        Aucune source vidéo disponible pour ce titre.
      </div>
    </div>
  </section>
</template>

<style scoped>
.detail-hero {
  position: relative;
  width: 100%;
  min-height: 270px;
  background-color: var(--surface-2);
  display: flex;
  align-items: flex-end;
  padding: 20px 16px;
  overflow: hidden;
}
.detail-hero-backdrop {
  position: absolute;
  inset: 0;
  background-size: cover;
  background-position: center;
  filter: blur(12px) brightness(0.6);
  transform: scale(1.1);
  z-index: 1;
}
.detail-hero-overlay {
  position: absolute;
  inset: 0;
  background: linear-gradient(to top, var(--bg) 0%, rgba(15, 25, 46, 0.55) 70%, rgba(15, 25, 46, 0.2) 100%);
  z-index: 2;
}
.detail-hero-body {
  position: relative;
  z-index: 3;
  display: flex;
  gap: 14px;
  width: 100%;
}
.detail-poster-wrap {
  width: 96px;
  height: 140px;
  border-radius: var(--radius-md);
  overflow: hidden;
  border: 1.5px solid var(--border);
  box-shadow: var(--shadow-elevated);
  flex-shrink: 0;
  background-color: var(--surface);
}
.detail-poster-wrap img { width: 100%; height: 100%; object-fit: cover; }
.detail-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
}
.detail-title {
  font-size: 19px;
  font-weight: 800;
  line-height: 1.25;
  color: var(--text);
  margin-bottom: 6px;
}
.detail-meta {
  font-size: 12px;
  color: var(--text-muted);
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;
}
.detail-actions { display: flex; gap: 8px; flex-wrap: wrap; }
.detail-body-container { padding: 16px; width: 100%; }
.detail-synopsis {
  font-size: 14px;
  line-height: 1.6;
  color: var(--text-muted);
  margin-bottom: 18px;
  background: var(--surface-card);
  padding: 14px;
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
}
.season-tabs {
  display: flex;
  gap: 8px;
  overflow-x: auto;
  padding-bottom: 8px;
  margin-bottom: 12px;
  scrollbar-width: none;
}
.season-tabs::-webkit-scrollbar { display: none; }
.season-tab {
  padding: 8px 16px;
  border-radius: var(--radius-full);
  background: var(--surface-2);
  border: 1px solid var(--border);
  color: var(--text-muted);
  font-size: 13px;
  font-weight: 700;
  white-space: nowrap;
}
.season-tab.active {
  background: var(--accent-gradient);
  color: #04070D;
  border-color: transparent;
  box-shadow: var(--accent-glow);
}
.episode-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  border-radius: var(--radius-md);
  background: var(--surface-card);
  border: 1px solid var(--border);
  margin-bottom: 8px;
  cursor: pointer;
}
.episode-number-badge {
  width: 36px;
  height: 36px;
  border-radius: 8px;
  background: var(--surface-2);
  border: 1px solid var(--border);
  color: var(--accent);
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 800;
  font-size: 14px;
  flex-shrink: 0;
}
.episode-info { flex: 1; min-width: 0; }
.episode-title {
  font-size: 14px;
  font-weight: 700;
  color: var(--text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.episode-duration { font-size: 11px; color: var(--text-dim); margin-top: 2px; }
.episode-play-icon {
  width: 32px;
  height: 32px;
  border-radius: var(--radius-full);
  background: var(--accent-soft);
  color: var(--accent);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
</style>
