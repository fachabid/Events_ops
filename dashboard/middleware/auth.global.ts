export default defineNuxtRouteMiddleware(async (to) => {
  // Pas d'exécution côté serveur (SPA)
  if (import.meta.server) return;

  const { isAuthenticated, initialized, fetchUser } = useAuth();

  if (!initialized.value) {
    await fetchUser();
  }

  const isLoginPage = to.path === '/login';

  if (!isAuthenticated.value && !isLoginPage) {
    return navigateTo('/login');
  }

  if (isAuthenticated.value && isLoginPage) {
    return navigateTo('/');
  }
});
