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

export async function apiClient<T>(endpoint: string, options?: RequestInit): Promise<ApiResponse<T>> {
  const res = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
  });

  const json = await res.json();
  if (!res.ok) {
    throw json.error || { code: 'HTTP_ERROR', message: `HTTP Error ${res.status}` };
  }
  return json;
}

export function useApi<T>(endpoint: string | null) {
  const [data, setData] = useState<ApiResponse<T> | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  const fetchData = useCallback(async (abortSignal?: AbortSignal) => {
    if (!endpoint) return;
    setLoading(true);
    setError(null);
    try {
      const result = await apiClient<T>(endpoint, { signal: abortSignal });
      setData(result);
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') return;
      setError(err as ApiError);
    } finally {
      setLoading(false);
    }
  }, [endpoint]);

  useEffect(() => {
    const controller = new AbortController();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchData(controller.signal);
    return () => controller.abort();
  }, [fetchData]);

  return { data, loading, error, retry: () => fetchData() };
}