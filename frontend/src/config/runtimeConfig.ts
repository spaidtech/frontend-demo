declare global {
  interface Window {
    __ENV__?: {
      API_BASE_URL?: string;
    };
  }
}

function normalizeBaseUrl(rawUrl: string | undefined): string | null {
  if (!rawUrl) {
    return null;
  }
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  return trimmed.length > 0 ? trimmed : null;
}

export function getApiBaseUrl(): string {
  const runtimeUrl = normalizeBaseUrl(window.__ENV__?.API_BASE_URL);
  if (runtimeUrl) {
    return runtimeUrl;
  }

  const buildTimeUrl = normalizeBaseUrl(import.meta.env.VITE_API_BASE_URL);
  if (buildTimeUrl) {
    return buildTimeUrl;
  }

  return 'http://localhost:4000';
}

export function getRuntimeConfigSource(): 'container-runtime' | 'vite-env' | 'local-default' {
  if (normalizeBaseUrl(window.__ENV__?.API_BASE_URL)) {
    return 'container-runtime';
  }
  if (normalizeBaseUrl(import.meta.env.VITE_API_BASE_URL)) {
    return 'vite-env';
  }
  return 'local-default';
}
