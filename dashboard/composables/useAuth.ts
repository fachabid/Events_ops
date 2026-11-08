export interface User {
  id: string;
  email: string;
  name: string;
  role: string;
}

export function useAuth() {
  const user = useState<User | null>('auth_user', () => null);
  const loading = useState<boolean>('auth_loading', () => false);
  const initialized = useState<boolean>('auth_initialized', () => false);
  const { apiFetch } = useApi();

  const fetchUser = async (): Promise<User | null> => {
    try {
      loading.value = true;
      const res = await apiFetch<{ user: User }>('/api/v1/auth/me');
      user.value = res.user;
      return res.user;
    } catch {
      user.value = null;
      return null;
    } finally {
      loading.value = false;
      initialized.value = true;
    }
  };

  const login = async (email: string, password: string): Promise<User> => {
    loading.value = true;
    try {
      const res = await apiFetch<{ user: User }>('/api/v1/auth/login', {
        method: 'POST',
        body: { email, password },
      });
      user.value = res.user;
      return res.user;
    } finally {
      loading.value = false;
    }
  };

  const logout = async (): Promise<void> => {
    try {
      await apiFetch('/api/v1/auth/logout', { method: 'POST' });
    } catch (e) {
      // Ignorer
    } finally {
      user.value = null;
      navigateTo('/login');
    }
  };

  const isAdmin = computed(() => user.value?.role === 'ADMIN');
  const canOperate = computed(() => user.value?.role === 'ADMIN' || user.value?.role === 'OPERATOR');
  const roleHumanLabel = computed(() => {
    switch (user.value?.role) {
      case 'ADMIN':
        return 'Administrateur';
      case 'OPERATOR':
        return 'Opérateur';
      case 'VIEWER':
        return 'Observateur';
      default:
        return user.value?.role || 'Opérateur';
    }
  });

  return {
    user,
    loading,
    initialized,
    isAuthenticated: computed(() => !!user.value),
    isAdmin,
    canOperate,
    roleHumanLabel,
    fetchUser,
    login,
    logout,
  };
}
