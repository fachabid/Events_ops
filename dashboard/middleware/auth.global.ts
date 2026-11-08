export default defineNuxtRouteMiddleware(async (to) => {
  // Pas d'exécution côté serveur (SPA)
  if (import.meta.server) return;

  const { isAuthenticated, initialized, fetchUser } = useAuth();

  if (!initialized.value) {
    await fetchUser();
  }

  const isLoginPage = to.path === '/login';

  if (!isAuthenticated.value && !isLoginPage) {
    return navigateTo({
      path: '/login',
      query: to.fullPath && to.fullPath !== '/' ? { redirect: to.fullPath } : undefined,
    });
  }

  if (isAuthenticated.value && isLoginPage) {
    const redirectParam = (to.query.redirect as string) || '/';
    const safeTarget = redirectParam.startsWith('/') && !redirectParam.startsWith('//') ? redirectParam : '/';
    return navigateTo(safeTarget);
  }
});
