<template>
  <div class="min-h-screen bg-canvas text-ink antialiased">
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
    <UNotifications />
  </div>
</template>

<script setup lang="ts">
// Titre d'onglet : « Page · EventOps », ou « EventOps » seul quand la page n'en définit pas.
useHead({
  titleTemplate: (title) => (title && title !== 'EventOps' ? `${title} · EventOps` : 'EventOps'),
});
</script>
