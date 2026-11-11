<template>
  <figure class="journey" aria-label="Exemple : un événement livré à la quatrième tentative, après 7 minutes 30 secondes">
    <div class="flex justify-between gap-3 text-xs text-ink-faint">
      <span>Exemple · <b class="font-mono font-medium text-ink-muted">order.created</b></span>
      <b class="font-mono font-medium text-ink-muted">14:02:00 → 14:09:30</b>
    </div>

    <!-- Frise à l'échelle : un segment par délai d'attente, une marque par tentative (le motif du logo) -->
    <div class="track" aria-hidden="true">
      <div class="segs">
        <div v-for="(w, i) in waits" :key="i" class="seg" :style="{ flex: `${w.seconds} 1 0`, animationDelay: `${0.15 + i * 0.4}s` }">{{ w.label }}</div>
      </div>
      <span
        v-for="(a, i) in attempts"
        :key="a.n"
        class="pt"
        :class="a.ok ? 'pt-ok' : 'pt-fail'"
        :style="{ left: `${(a.at / total) * 100}%`, animationDelay: `${[0, 0.45, 0.9, 1.5][i]}s` }"
      >{{ a.n }}</span>
      <div class="ticks">
        <i v-for="m in minutes" :key="m" :style="{ left: `${((m * 60) / total) * 100}%` }"></i>
        <span class="tick-start" style="left: 0">0</span>
        <span v-for="m in [2, 4, 6]" :key="`l${m}`" :style="{ left: `${((m * 60) / total) * 100}%` }">{{ m }} min</span>
      </div>
    </div>

    <ol class="m-0 grid list-none grid-cols-4 gap-3 border-t border-line p-0 pt-3.5">
      <li v-for="a in attempts" :key="a.n" class="grid min-w-0 gap-0.5 text-[13px] leading-snug">
        <b class="font-medium" :class="a.ok ? 'text-ok' : 'text-danger'">{{ a.n }} · {{ a.ok ? 'Livré' : 'Échec' }}</b>
        <span class="font-mono text-xs text-ink-faint">{{ a.time }} · {{ a.detail }}</span>
      </li>
    </ol>

    <p class="flex flex-wrap gap-x-4 gap-y-1 font-mono text-[12.5px] text-ink-muted">
      <span><b class="font-medium text-ink">4</b> tentatives</span>
      <span><b class="font-medium text-ink">3</b> échecs</span>
      <span>livré en <b class="font-medium text-ink">7 min 30 s</b></span>
    </p>
    <p class="text-xs text-ink-faint">Illustration d'un parcours de réessais. Elle ne reflète pas vos données.</p>
  </figure>
</template>

<script setup lang="ts">
// Exemple fixe : départ à 14:02:00, attentes de 30 s, 2 min puis 5 min, livraison à la quatrième tentative
const waits = [
  { seconds: 30, label: '30 s' },
  { seconds: 120, label: '2 min' },
  { seconds: 300, label: '5 min' },
];
const total = waits.reduce((sum, w) => sum + w.seconds, 0);
const attempts = [
  { n: 1, at: 0, ok: false, time: '14:02:00', detail: 'HTTP 503' },
  { n: 2, at: 30, ok: false, time: '14:02:30', detail: 'HTTP 503' },
  { n: 3, at: 150, ok: false, time: '14:04:30', detail: 'délai dépassé' },
  { n: 4, at: 450, ok: true, time: '14:09:30', detail: 'HTTP 200' },
];
const minutes = Array.from({ length: Math.floor(total / 60) + 1 }, (_, i) => i);
</script>

<style scoped>
.journey { margin: 2.25rem 0 0; display: grid; gap: 0.875rem; }
.track { position: relative; padding-top: 2.5rem; }
.segs { display: flex; gap: 3px; height: 30px; }
.seg {
  display: grid; place-items: center; min-width: 0; background: rgb(var(--raised)); color: rgb(var(--text-muted));
  font: 400 12px/1 'JetBrains Mono', ui-monospace, monospace; white-space: nowrap; transform-origin: left center;
  animation: journey-grow 0.5s cubic-bezier(0.2, 0.7, 0.2, 1) both;
}
.pt {
  position: absolute; top: 0; transform: translateX(-50%); display: grid; justify-items: center; gap: 4px;
  font: 500 12px/1 'JetBrains Mono', ui-monospace, monospace; color: rgb(var(--text-muted));
  animation: journey-appear 0.3s ease-out both;
}
.pt::after { content: ''; width: 12px; height: 12px; border-radius: 9999px; display: block; }
.pt-fail::after { border: 2px solid rgb(var(--danger)); }
.pt-ok { color: rgb(var(--ok)); }
.pt-ok::after { background: rgb(var(--ok)); }
.ticks { position: relative; height: 18px; margin-top: 6px; border-top: 1px solid rgb(var(--line-strong)); }
.ticks i { position: absolute; top: -4px; width: 1px; height: 4px; background: rgb(var(--line-strong)); }
.ticks span { position: absolute; top: 4px; transform: translateX(-50%); font: 400 12px/1 'JetBrains Mono', ui-monospace, monospace; color: rgb(var(--text-faint)); }
.ticks .tick-start { transform: none; }
@keyframes journey-grow { from { transform: scaleX(0); opacity: 0.3; } to { transform: scaleX(1); opacity: 1; } }
@keyframes journey-appear { from { opacity: 0; } to { opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .seg, .pt { animation: none; } }
</style>
