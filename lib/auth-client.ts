import { createAuthClient } from 'better-auth/react';
import { dashClient } from '@better-auth/infra/client';

let inMemoryBearerToken: string | null = null;
let fetchBridgeInstalled = false;

export function setInMemoryAuthToken(token: string | null): void {
  inMemoryBearerToken = token ? token.trim() : null;
}

export function getInMemoryAuthToken(): string | null {
  return inMemoryBearerToken;
}

export function installAuthFetchBridge(): void {
  if (typeof window === 'undefined' || fetchBridgeInstalled) return;
  fetchBridgeInstalled = true;

  try {
    const descriptor =
      Object.getOwnPropertyDescriptor(window, 'fetch') ||
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(window), 'fetch');

    if (descriptor && descriptor.configurable === false && !descriptor.writable) {
      return;
    }

    const originalFetch = window.fetch.bind(window);

    const wrappedFetch = async (
      input: RequestInfo | URL,
      init?: RequestInit
    ): Promise<Response> => {
      const rawUrl =
        typeof input === 'string'
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;

      let isSameOriginApi = false;
      try {
        const parsed = new URL(rawUrl, window.location.origin);
        isSameOriginApi =
          parsed.origin === window.location.origin && parsed.pathname.startsWith('/api/');
      } catch {
        isSameOriginApi = rawUrl.startsWith('/api/');
      }

      if (isSameOriginApi && inMemoryBearerToken) {
        const headers = new Headers(
          init?.headers ?? (input instanceof Request ? input.headers : undefined)
        );
        if (!headers.has('Authorization')) {
          headers.set('Authorization', `Bearer ${inMemoryBearerToken}`);
        }
        const nextInit: RequestInit = {
          ...init,
          headers,
          credentials: init?.credentials ?? 'include',
        };
        const response = await originalFetch(input, nextInit);
        const refreshedToken = response.headers.get('set-auth-token');
        if (refreshedToken) {
          inMemoryBearerToken = refreshedToken;
        }
        return response;
      }

      const response = await originalFetch(input, init);
      if (isSameOriginApi) {
        const newToken = response.headers.get('set-auth-token');
        if (newToken) {
          inMemoryBearerToken = newToken;
        }
      }
      return response;
    };

    Object.defineProperty(window, 'fetch', {
      value: wrappedFetch,
      writable: true,
      configurable: true,
    });
  } catch {
    // Fallback to native fetch + Partitioned HttpOnly cookies when window.fetch is locked
  }
}

export const authClient = createAuthClient({
  baseURL: typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000',
  plugins: [dashClient()],
  fetchOptions: {
    credentials: 'include',
    onResponse(ctx) {
      const token = ctx.response.headers.get('set-auth-token');
      if (token) {
        inMemoryBearerToken = token;
      }
    },
  },
});

export const { signIn, signUp, signOut, useSession } = authClient;
