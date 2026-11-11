<template>
  <div class="flex min-h-dvh items-center justify-center bg-canvas px-4 py-10 text-ink">
    <main class="w-full max-w-[340px]">
      <slot />
      <p class="mt-8 text-center text-xs leading-relaxed text-ink-faint">
        EventOps v{{ appVersion }} · licence MIT<br />
        Conçu par CHABI DOSSOUMON Abdou Fawaz
      </p>
    </main>
  </div>
</template>

<script setup lang="ts">
const appVersion = useRuntimeConfig().public.appVersion as string;
</script>
