import axios from 'axios';

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('railconnect_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export function getApiErrorMessage(err: unknown, fallback = 'Request failed. Please try again.'): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as
      | { error?: { message?: string; title?: string; suggestedSolutions?: string[] }; message?: string }
      | undefined;
    if (data?.error?.message) {
      return data.error.title ? `${data.error.title}: ${data.error.message}` : data.error.message;
    }
    if (data?.message) return data.message;
    if (err.code === 'ECONNABORTED') return 'Request timed out. Verify the backend server is running.';
    if (!err.response) return 'Cannot reach backend API server on port 5000.';
  }
  if (err instanceof Error) return err.message;
  return fallback;
}
