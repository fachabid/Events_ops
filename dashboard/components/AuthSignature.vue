<template>
  <p class="text-xs leading-relaxed text-ink-faint">
    EventOps v{{ appVersion }} · licence MIT<br />
    Conçu par CHABI DOSSOUMON Abdou Fawaz<br />
    <a href="https://github.com/fachabid" target="_blank" rel="noopener noreferrer" class="text-ink-muted underline-offset-2 hover:text-ink hover:underline focus-visible:underline">github.com/fachabid</a>
  </p>
</template>

<script setup lang="ts">
/** Signature de l'auteur, affichée sur les pages d'authentification. La version vient de dashboard/package.json. */
const appVersion = useRuntimeConfig().public.appVersion as string;
</script>
