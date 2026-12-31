import axios, { AxiosError, AxiosInstance, CanceledError, InternalAxiosRequestConfig } from 'axios';
import { logger } from '../lib/logger';
import { ConnectionError, isConnectionError, startWaiting, stopWaiting } from '../lib/connection';
import { getGlobalToastFn } from '../lib/toastBridge';
import { ApiError } from '../types/api';


// Get API base URL from environment variables
const _rawApiUrl: string =
  (import.meta.env.VITE_APP_API_URL as string | undefined) ??
  (() => {
    throw new Error('API URL not configured. Please set VITE_APP_API_URL in your .env file.');
  })();

// All backend routes are mounted under /api — append it once here so every
// relative path (e.g. '/users', '/flats') resolves to '<host>/api/users'.
const BASE_API_URL: string = _rawApiUrl.replace(/\/+$/, '') + '/api';

// ---------------------------------------------------------------------------
// In-memory access token — never written to localStorage or any browser storage.
// Storing tokens in localStorage exposes them to XSS attacks. The refreshToken
// is managed entirely by the backend as an httpOnly cookie.
// ---------------------------------------------------------------------------
let inMemoryAccessToken: string | null = null;

export const setInMemoryAccessToken = (token: string | null): void => {
  inMemoryAccessToken = token;
};

export const getInMemoryAccessToken = (): string | null => {
  return inMemoryAccessToken;
};

// Callback registered by AuthProvider so the axios interceptor can trigger
// a token refresh without importing React context (which would create a circular dep).
let refreshAccessTokenCallback: (() => Promise<string | null>) | null = null;

// Registers the refresh callback. Called once by AuthProvider on mount.
export const setRefreshTokenCallback = (callback: () => Promise<string | null>) => {
  refreshAccessTokenCallback = callback;
};

let isRefreshing = false;
// Queued requests that arrived while a token refresh was in progress.
// They receive the new token (or null on failure) once the refresh settles.
let refreshSubscribers: Array<(token: string | null) => void> = [];
let isRedirecting = false; // Prevents multiple simultaneous redirects to /login
let isLogoutInProgress = false;
const requestControllers = new Set<AbortController>();

export const cancelPendingApiRequests = (): void => {
  requestControllers.forEach(controller => controller.abort());
  requestControllers.clear();
};

export const setLogoutInProgress = (value: boolean): void => {
  isLogoutInProgress = value;
};

const redirectToLogin = (reason: 'session_expired' | 'logout' = 'session_expired') => {
  if (isRedirecting) return;
  const currentPath = window.location.pathname;
  const isAlreadyOnLogin = currentPath === '/login' || currentPath.startsWith('/login/');
  if (isAlreadyOnLogin) return;

  isRedirecting = true;
  const target = reason === 'logout' ? '/login' : '/login?reason=session_expired';
  window.location.assign(target);

  setTimeout(() => {
    isRedirecting = false;
  }, 300);
};

function onRefreshed(token: string | null): void {
  refreshSubscribers.forEach(callback => callback(token));
  refreshSubscribers = [];
}

function addRefreshSubscriber(callback: (token: string | null) => void): void {
  refreshSubscribers.push(callback);
}

export const apiClient: AxiosInstance = axios.create({
  baseURL: BASE_API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 90000, // 90 seconds timeout for slower popup/API workflows
  withCredentials: true, // Send httpOnly cookies (refreshToken) on every request
});

// Endpoints that must NOT carry an Authorization header.
// Sending a token on /refresh would cause the backend to reject the request
// since the token may already be expired.
// NOTE: these must match the path passed to apiClient methods (e.g. '/auth/login'),
// NOT the full URL. Axios config.url is the relative path only, not baseURL + path.
const UNAUTHENTICATED_PATHS = ['/auth/refresh', '/auth/login', '/auth/register', '/auth/forgot-password', '/auth/reset-password'];

// ---------------------------------------------------------------------------
// The server sleeps when nobody uses it and restarts on every update. Loading a page or logging in
// is tried again until it answers. Saving is not, because it could be saved twice.
// ---------------------------------------------------------------------------
const GIVE_UP_AFTER = 90_000;
const TRY_AGAIN_AFTER = 3_000;
const SLOW_AFTER = 6_000;

/** What is remembered about one request while it is tried again. A class, because axios copies plain objects. */
class Attempt {
  startedAt = Date.now();
  slowTimer?: ReturnType<typeof setTimeout>;
}
type TrackedConfig = InternalAxiosRequestConfig & { attempt?: Attempt };

const isNotReached = (error: AxiosError) =>
  error.code !== 'ERR_CANCELED' && (!error.response || [502, 503, 504].includes(error.response.status));

const canTryAgain = (config: InternalAxiosRequestConfig) =>
  config.method === 'get' || ['/auth/refresh', '/auth/login'].some((path) => config.url?.includes(path));

function finish(config?: TrackedConfig) {
  if (!config?.attempt) return;
  clearTimeout(config.attempt.slowTimer);
  stopWaiting(config.attempt);
}

apiClient.interceptors.request.use((config: TrackedConfig) => {
  const attempt = (config.attempt ??= new Attempt());
  attempt.slowTimer = setTimeout(() => startWaiting(attempt), SLOW_AFTER);
  return config;
});

apiClient.interceptors.response.use(
  (response) => {
    finish(response.config);
    return response;
  },
  async (error: AxiosError) => {
    const config = error.config as TrackedConfig | undefined;
    if (!config?.attempt || !isNotReached(error)) {
      finish(config);
      return Promise.reject(error);
    }
    clearTimeout(config.attempt.slowTimer);
    if (canTryAgain(config) && Date.now() - config.attempt.startedAt < GIVE_UP_AFTER) {
      startWaiting(config.attempt);
      await new Promise((resolve) => setTimeout(resolve, TRY_AGAIN_AFTER));
      return apiClient(config);
    }
    finish(config);
    return Promise.reject(new ConnectionError());
  }
);

// Request interceptor - attach Authorization header with accessToken
apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const url = config.url || '';
    const isLogoutEndpoint = url.includes('/auth/revoke');
    if (sessionStorage.getItem('__flatledger_manual_logout') === '1' && !isLogoutEndpoint) {
      return Promise.reject(new CanceledError('Request canceled because the user logged out'));
    }

    if (!isLogoutEndpoint) {
      const controller = new AbortController();
      requestControllers.add(controller);
      config.signal = controller.signal;
      (config as any).__logoutController = controller;
    }

    // Skip auth header for unauthenticated endpoints (login, register, token refresh)
    const isUnauthenticated = UNAUTHENTICATED_PATHS.some(path => url.includes(path));

    if (!isUnauthenticated) {
      // Read access token from memory only — never from localStorage or cookies
      const token = getInMemoryAccessToken();
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    }

    return config;
  },
  error => {
    return Promise.reject(error);
  }
);

// Response interceptor - handle 401 errors with token refresh
apiClient.interceptors.response.use(
  response => {
    const controller = (response.config as any).__logoutController as AbortController | undefined;
    if (controller) requestControllers.delete(controller);
    return response;
  },
  async (error: AxiosError<ApiError>) => {
    if (isConnectionError(error)) return Promise.reject(error);

    const originalRequest = error.config;
    const controller = (originalRequest as any)?.__logoutController as AbortController | undefined;
    if (controller) requestControllers.delete(controller);

    if (!originalRequest) {
      return Promise.reject(error);
    }

    // If response status is 401, attempt token refresh
    if (error.response?.status === 401) {
      // Dashboard requests can finish after a manual logout. Reject them without
      // refreshing, since the user has explicitly ended this session.
      if (sessionStorage.getItem('__flatledger_manual_logout') === '1') {
        return Promise.reject(error);
      }

      // Manual logout should not be treated as session expiry.
      if (isLogoutInProgress) {
        logger.log('[API Client] Logout in progress; skipping refresh and session-expired redirect');
        return Promise.reject(error);
      }

      // Never retry token-refresh or login requests — avoids infinite refresh loops
      const requestUrl = originalRequest.url || '';
      const isAuthEndpoint = UNAUTHENTICATED_PATHS.some(path => requestUrl.includes(path));
      if (isAuthEndpoint) {
        logger.log('[API Client] Auth endpoint returned 401, not retrying');
        return Promise.reject(error);
      }

      // Guard against infinite retry: only attempt one refresh per original request
      if ((originalRequest as any)._retry) {
        logger.log('[API Client] Request already retried, rejecting');
        return Promise.reject(error);
      }

      // Mark this request as retried
      (originalRequest as any)._retry = true;

      // Check if refresh callback is registered
      if (!refreshAccessTokenCallback) {
        logger.warn('[API Client] No refresh token callback registered');
        setInMemoryAccessToken(null);
        redirectToLogin('session_expired');
        return Promise.reject(error);
      }

      if (!isRefreshing) {
        isRefreshing = true;

        try {
          logger.log('[API Client] Attempting to refresh access token');

          // Attempt refreshAccessToken() from AuthProvider
          const newAccessToken = await refreshAccessTokenCallback();

          if (newAccessToken) {
            // Refresh succeeded — update in-memory token
            logger.log('[API Client] Token refreshed successfully');
            setInMemoryAccessToken(newAccessToken);

            // Notify all waiting requests
            onRefreshed(newAccessToken);
            isRefreshing = false;

            // Retry original request once with new token
            originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
            return apiClient(originalRequest);
          } else {
            // Refresh failed — clear in-memory token, AuthProvider.logout() was called
            setInMemoryAccessToken(null);
            isRefreshing = false;
            // Signal failure to all queued requests so they reject instead of hanging
            onRefreshed(null);

            logger.error('[API Client] Token refresh failed, logout initiated');
            if (sessionStorage.getItem('__flatledger_manual_logout') !== '1') {
              redirectToLogin('session_expired');
            }

            return Promise.reject(error);
          }
        } catch (refreshError) {
          // Exception during refresh
          isRefreshing = false;
          // Signal failure to all queued requests so they reject instead of hanging
          onRefreshed(null);

          logger.error('[API Client] Exception during token refresh', refreshError);
          // Not reached is not the same as logged out.
          if (!isConnectionError(refreshError) && sessionStorage.getItem('__flatledger_manual_logout') !== '1') {
            redirectToLogin('session_expired');
          }

          return Promise.reject(refreshError);
        }
      }

      // If a refresh is already in progress, wait for it
      return new Promise((resolve, reject) => {
        addRefreshSubscriber((token: string | null) => {
          if (!token) return reject(error);
          originalRequest.headers.Authorization = `Bearer ${token}`;
          resolve(apiClient(originalRequest));
        });
      });
    }

    // Rate limit — show a global toast and let the caller decide further UI changes
    if (error.response?.status === 429) {
      getGlobalToastFn()?.('Too many attempts. Please wait a minute and try again.', 'error');
    }

    // Not allowed. When the plan has ended, the page already says so.
    const forbidden = error.response?.data as { code?: string; message?: string } | undefined;
    if (error.response?.status === 403 && forbidden?.code !== 'PLAN_ENDED') {
      getGlobalToastFn()?.(forbidden?.message || "You don't have permission to do this.", 'error');
    }

    // Not a 401/429/403 error (or already handled above), reject normally
    return Promise.reject(error);
  }
);


export default apiClient;
