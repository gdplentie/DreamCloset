export interface AccountSettings {
  darkMode: boolean;
  colorblindMode: 'none' | 'protanopia' | 'deuteranopia' | 'tritanopia';
  fontSize: number;
}

export interface AccountUser {
  id: number;
  name: string;
  email: string;
  joinedAt?: string | null;
  settings: AccountSettings;
}

const API_BASE = '/api';

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...options,
      credentials: 'include',
      headers: {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...options.headers,
      },
    });
  } catch {
    throw new Error('Não foi possível conectar ao servidor. Verifique se o backend está em execução.');
  }

  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.erro || 'Ocorreu um erro na comunicação com o servidor.');
  return data as T;
}

export const api = {
  signup: (data: { name: string; email: string; password: string }) =>
    request<{ user: AccountUser }>('/auth/signup', { method: 'POST', body: JSON.stringify(data) }),
  login: (data: { email: string; password: string }) =>
    request<{ user: AccountUser }>('/auth/login', { method: 'POST', body: JSON.stringify(data) }),
  me: () => request<{ user: AccountUser }>('/auth/me'),
  logout: () => request<void>('/auth/logout', { method: 'POST' }),
  updateProfile: (data: { name: string; email: string }) =>
    request<{ user: AccountUser }>('/account/profile', { method: 'PATCH', body: JSON.stringify(data) }),
  updatePassword: (data: { currentPassword: string; newPassword: string }) =>
    request<{ mensagem: string }>('/account/password', { method: 'PATCH', body: JSON.stringify(data) }),
  updateSettings: (settings: AccountSettings) =>
    request<{ mensagem: string }>('/account/settings', { method: 'PATCH', body: JSON.stringify(settings) }),
  deleteAccount: () => request<void>('/account', { method: 'DELETE' }),
};
