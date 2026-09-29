<template>
  <div class="min-h-screen bg-[#0b0f19] flex items-center justify-center p-4 relative overflow-hidden">
    <!-- Fond décoratif avec halo discret et sobre -->
    <div class="absolute -top-40 -left-40 w-96 h-96 bg-emerald-500/5 rounded-full blur-3xl pointer-events-none"></div>
    <div class="absolute -bottom-40 -right-40 w-96 h-96 bg-slate-700/10 rounded-full blur-3xl pointer-events-none"></div>

    <div class="relative z-10 w-full max-w-md">
      <slot />
    </div>
  </div>
</template>
