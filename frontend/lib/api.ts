import { useState, useEffect, useCallback } from 'react';

// Cấu hình Base URL kết nối sang FastAPI
export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

export interface ApiError {
  code: string;
  message: string;
}

export interface ApiResponse<T> {
  run: Record<string, unknown>;
  data: T;
  error?: ApiError;
}

const metaCache = new Map<string, Promise<unknown>>();

export async function apiClient<T>(endpoint: string, options?: RequestInit): Promise<ApiResponse<T>> {
  const headers = { ...options?.headers } as Record<string, string>;
  if (!(options?.body instanceof FormData)) {
    headers['Content-Type'] = headers['Content-Type'] || 'application/json';
  } else {
    delete headers['Content-Type'];
  }

  try {
    const res = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers,
    });

    const text = await res.text();
    let json;
    try {
      json = text ? JSON.parse(text) : {};
    } catch {
      throw { code: 'PARSE_ERROR', message: 'Server data parsing error (not JSON).' };
    }

    if (!res.ok) {
      throw json.error || { code: 'HTTP_ERROR', message: `Server connection error (Status code: ${res.status}).` };
    }
    return json;
  } catch (err: unknown) {
    if (err instanceof Error && err.name === 'AbortError') throw err;
    if (typeof err === 'object' && err !== null && 'code' in err) throw err;
    throw { code: 'NETWORK_ERROR', message: 'Cannot connect to the server. Please check your network.' };
  }
}

export function isVerifiedRun(run: { is_demo?: boolean } | null, warnings?: { severity?: string }[]) {
  if (!run || run.is_demo) return false;
  return !warnings?.some(w => w.severity === 'error');
}

export function useApi<T>(endpoint: string | null) {
  const [data, setData] = useState<ApiResponse<T> | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  const fetchData = useCallback(async (abortSignal?: AbortSignal, forceRetry = false) => {
    if (!endpoint) return;
    setLoading(true);
    setError(null);
    try {
      let promise;
      if (endpoint === '/api/meta' && !forceRetry) {
        if (!metaCache.has(endpoint)) {
          const p = apiClient<T>(endpoint).catch(err => {
            metaCache.delete(endpoint);
            throw err;
          });
          metaCache.set(endpoint, p);
        }
        promise = metaCache.get(endpoint)!;
      } else {
        promise = apiClient<T>(endpoint, { signal: abortSignal });
      }
      const result = await promise as ApiResponse<T>;
      if (abortSignal?.aborted) return;
      setData(result);
      setLoading(false);
    } catch (err: unknown) {
      if (abortSignal?.aborted) return;
      if (err instanceof Error && err.name === 'AbortError') return;
      setError(err as ApiError);
      setLoading(false);
    }
  }, [endpoint]);

  useEffect(() => {
    const controller = new AbortController();
    setTimeout(() => { void fetchData(controller.signal); }, 0);
    return () => controller.abort();
  }, [fetchData]);

  return { data, loading, error, retry: () => fetchData(undefined, true) };
}