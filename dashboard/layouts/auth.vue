<template>
  <div class="min-h-dvh bg-canvas text-ink lg:grid lg:grid-cols-[1.15fr_1fr]">
    <!-- Grand écran : panneau de marque (le produit en un coup d'œil) -->
    <aside class="hidden min-w-0 flex-col justify-between gap-10 border-r border-line bg-surface px-14 pb-10 pt-12 lg:flex">
      <!-- -ml-3 : le dessin du signe a une marge interne, on aligne les segments sur le texte -->
      <AppMark :size="200" label="EventOps" class="-ml-3" />
      <div>
        <p class="max-w-[24ch] text-balance text-[32px] font-semibold leading-tight tracking-tight">La fiabilité de vos webhooks, sous votre contrôle.</p>
        <p class="mt-3 max-w-[46ch] text-ui text-ink-muted">Chaque événement est réessayé, tracé et, si besoin, rejoué. Vous savez toujours où il en est.</p>
        <AuthJourney />
      </div>
      <AuthSignature />
    </aside>

    <main class="flex min-h-dvh min-w-0 items-center justify-center px-4 py-10 lg:px-12">
      <div class="grid w-full max-w-[420px] gap-6">
        <!-- Petit écran : marque et promesse au-dessus de la carte -->
        <div class="grid gap-3 lg:hidden">
          <AppMark :size="96" label="EventOps" />
          <p class="text-ui text-ink-muted">La fiabilité de vos webhooks, sous votre contrôle.</p>
        </div>
        <slot />
        <AuthSignature class="text-center lg:hidden" />
      </div>
    </main>
  </div>
</template>
