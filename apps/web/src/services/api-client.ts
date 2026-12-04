export interface StoredTokens {
  accessToken: string;
  refreshToken: string;
}

const TOKEN_STORAGE_KEY = 'mobiguard.auth.tokens';

export function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_URL as string | undefined;
  if (configured && configured.trim().length > 0) {
    return configured.replace(/\/$/, '');
  }
  return '/api/v1';
}

export function getStoredTokens(): StoredTokens | null {
  try {
    const raw = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredTokens>;
    if (parsed.accessToken && parsed.refreshToken) {
      return {
        accessToken: parsed.accessToken,
        refreshToken: parsed.refreshToken,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveStoredTokens(tokens: StoredTokens | null): void {
  if (!tokens) {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    return;
  }
  localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(tokens));
}

export class ApiError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

let refreshPromise: Promise<StoredTokens | null> | null = null;

async function attemptTokenRefresh(): Promise<StoredTokens | null> {
  const current = getStoredTokens();
  if (!current?.refreshToken) {
    return null;
  }

  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const res = await fetch(`${getApiBaseUrl()}/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken: current.refreshToken }),
        });
        if (!res.ok) {
          saveStoredTokens(null);
          return null;
        }
        const data = (await res.json()) as {
          tokens: { accessToken: string; refreshToken: string };
        };
        const next: StoredTokens = {
          accessToken: data.tokens.accessToken,
          refreshToken: data.tokens.refreshToken,
        };
        saveStoredTokens(next);
        return next;
      } catch {
        return null;
      } finally {
        refreshPromise = null;
      }
    })();
  }

  return refreshPromise;
}

export async function refreshSessionTokens(): Promise<StoredTokens | null> {
  return attemptTokenRefresh();
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    auth?: boolean;
    bearerToken?: string;
  } = {},
): Promise<T> {
  const { method = 'GET', body, auth = true, bearerToken } = options;

  const execute = async (accessToken?: string): Promise<Response> => {
    const headers: Record<string, string> = {};
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    const tokenToUse = bearerToken ?? (auth ? accessToken : undefined);
    if (tokenToUse) {
      headers.Authorization = `Bearer ${tokenToUse}`;
    }

    return fetch(`${getApiBaseUrl()}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  };

  let tokens = auth && !bearerToken ? getStoredTokens() : null;
  let response = await execute(tokens?.accessToken);

  if (response.status === 401 && auth && !bearerToken && tokens?.refreshToken) {
    const refreshed = await attemptTokenRefresh();
    if (refreshed) {
      tokens = refreshed;
      response = await execute(tokens.accessToken);
    }
  }

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    let parsedJson = false;
    try {
      const errBody = (await response.json()) as {
        message?: string | string[];
      };
      parsedJson = true;
      if (Array.isArray(errBody.message)) {
        message = errBody.message.join('; ');
      } else if (typeof errBody.message === 'string') {
        message = errBody.message;
      }
    } catch {
      // keep fallback message
    }
    if (
      !parsedJson &&
      response.status === 404 &&
      !(import.meta.env.VITE_API_URL as string | undefined)?.trim() &&
      typeof window !== 'undefined' &&
      window.location.hostname !== 'localhost' &&
      window.location.hostname !== '127.0.0.1'
    ) {
      message =
        'API MobiGuard não configurada neste ambiente (defina VITE_API_URL na Vercel a apontar para a API publicada).';
    }
    throw new ApiError(response.status, message);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}
