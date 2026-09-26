export function useApi() {
  const config = useRuntimeConfig();
  const baseURL = config.public.apiBase || '';

  const apiFetch = async <T = any>(url: string, options: any = {}): Promise<T> => {
    return $fetch<T>(url, {
      baseURL,
      credentials: 'include', // Envoie systématique du cookie HttpOnly
      headers: {
        'Accept': 'application/json',
        ...(options.headers || {}),
      },
      ...options,
    });
  };

  return {
    apiFetch,
  };
}
