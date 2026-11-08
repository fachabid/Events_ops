<template>
  <div class="min-h-screen bg-[#08090d] text-[#f0f6fc] flex flex-col items-center justify-between p-4 sm:p-6 selection:bg-emerald-500/20 selection:text-emerald-300 relative overflow-hidden">
    <!-- Fond d'ambiance d'ingénierie : Grille technique & lueur radiale émeraude -->
    <div class="absolute inset-0 bg-[linear-gradient(to_right,#161b22_1px,transparent_1px),linear-gradient(to_bottom,#161b22_1px,transparent_1px)] bg-[size:3.5rem_3.5rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_50%,#000_70%,transparent_100%)] opacity-35 pointer-events-none"></div>
    <div class="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-emerald-500/5 rounded-full blur-3xl pointer-events-none"></div>

    <!-- Barre d'état technique discrète -->
    <div class="w-full max-w-[420px] pt-2 flex items-center justify-between text-[11px] font-mono text-[#6e7681] z-10 select-none">
      <div class="flex items-center gap-1.5">
        <span class="inline-block w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
        <span class="text-[#8b949e]">Moteur EventOps opérationnel</span>
      </div>
      <div class="flex items-center gap-2">
        <span>Fastify 5</span>
        <span class="text-[#30363d]">•</span>
        <span>PostgreSQL 16</span>
      </div>
    </div>

    <!-- Conteneur Formulaire Principal -->
    <div class="w-full max-w-[420px] my-auto z-10 py-6">
      <slot />
    </div>

    <!-- Pied de page : Sécurité & Conformité -->
    <div class="w-full max-w-[420px] pb-2 text-center text-[11px] font-mono text-[#6e7681] z-10 space-y-2 select-none">
      <div class="flex items-center justify-center gap-3 text-[#8b949e]">
        <span class="flex items-center gap-1">
          <UIcon name="i-heroicons-shield-check" class="w-3.5 h-3.5 text-emerald-400" />
          <span>Sessions HttpOnly</span>
        </span>
        <span class="text-[#30363d]">•</span>
        <span class="flex items-center gap-1">
          <UIcon name="i-heroicons-finger-print" class="w-3.5 h-3.5 text-emerald-400" />
          <span>Audit RBAC</span>
        </span>
        <span class="text-[#30363d]">•</span>
        <span class="flex items-center gap-1">
          <UIcon name="i-heroicons-lock-closed" class="w-3.5 h-3.5 text-emerald-400" />
          <span>Anti-SSRF</span>
        </span>
      </div>
      <p class="text-[10px] text-[#484f58]">
        EventOps — Plateforme d'ingénierie et de résilience webhook auto-hébergée
      </p>
    </div>
  </div>
</template>
