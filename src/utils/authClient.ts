// Strictly in-memory Bearer token store (never persisted in localStorage or sessionStorage)
let inMemoryToken: string | null = null;
let onUnauthorizedHandler: ((message?: string) => void) | null = null;

export function getAuthToken(): string | null {
  return inMemoryToken;
}

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
}

export function clearAuthToken(): void {
  inMemoryToken = null;
}

export function registerUnauthorizedHandler(cb: ((message?: string) => void) | null): void {
  onUnauthorizedHandler = cb;
}

export async function authFetch(
  input: RequestInfo | URL,
  init: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(init.headers || {});
  if (inMemoryToken) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  }
  const response = await fetch(input, { ...init, headers });
  if (response.status === 401 && inMemoryToken) {
    let msg = 'Votre session a expiré. Veuillez vous reconnecter.';
    try {
      const cloned = response.clone();
      const body = await cloned.json();
      if (typeof body?.error === 'string') msg = body.error;
    } catch {
      // Ignore parse error
    }
    inMemoryToken = null;
    if (onUnauthorizedHandler) onUnauthorizedHandler(msg);
  }
  return response;
}
