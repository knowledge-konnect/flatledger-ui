import { useSyncExternalStore } from 'react';

/** The server could not be reached. It says nothing about the login or the data. */
export class ConnectionError extends Error {
  readonly isConnection = true;
  constructor() {
    super('Not connected. Please try again.');
  }
}

export const isConnectionError = (error: unknown): boolean => Boolean((error as ConnectionError | undefined)?.isConnection);

// Requests that are still waiting for the server, for the "Connecting" message.
const waiting = new Set<object>();
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());

export function startWaiting(request: object) {
  if (!waiting.has(request)) { waiting.add(request); changed(); }
}

export function stopWaiting(request: object) {
  if (waiting.delete(request)) changed();
}

export function useIsConnecting(): boolean {
  return useSyncExternalStore((listener) => { listeners.add(listener); return () => listeners.delete(listener); }, () => waiting.size > 0);
}
