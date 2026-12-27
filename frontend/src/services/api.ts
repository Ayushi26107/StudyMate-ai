function resolveApiBase(): string {
  const raw = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
  if (!raw || /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?(\/|$)/i.test(raw)) {
    return '/api';
  }
  return raw;
}

const API_BASE = resolveApiBase();

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function getToken(): string | null {
  return localStorage.getItem('studymate_token');
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> | undefined),
  };

  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    let msg = `Request failed with status ${res.status}`;
    try {
      const err = await res.json();
      if (err?.detail) {
        msg = typeof err.detail === 'string' ? err.detail : JSON.stringify(err.detail);
      }
    } catch {
      // ignore JSON parse failure
    }
    if (res.status === 401) {
      localStorage.removeItem('studymate_token');
    }
    throw new ApiError(msg, res.status);
  }

  if (res.status === 204) {
    return undefined as T;
  }
  return res.json() as Promise<T>;
}

export const api = {
  get: <T>(path: string) => request<T>(path, { method: 'GET' }),
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, {
      method: 'POST',
      body: body instanceof FormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
    }),
  put: <T>(path: string, body?: unknown) =>
    request<T>(path, {
      method: 'PUT',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }),
  patch: <T>(path: string, body?: unknown) =>
    request<T>(path, {
      method: 'PATCH',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }),
  delete: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
  downloadBlob: async (path: string, filename: string) => {
    const token = getToken();
    const res = await fetch(`${API_BASE}${path}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      throw new ApiError(`Download failed (${res.status})`, res.status);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
  fetchBlob: async (path: string): Promise<Blob> => {
    const token = getToken();
    const res = await fetch(`${API_BASE}${path}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      throw new ApiError(`Failed to load file (${res.status})`, res.status);
    }
    return res.blob();
  },
  postDownloadBlob: async (path: string, body: unknown, filename: string) => {
    const token = getToken();
    const res = await fetch(`${API_BASE}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      let msg = `Export failed (${res.status})`;
      try {
        const err = await res.json();
        if (err?.detail) msg = String(err.detail);
      } catch {
        // ignore JSON parse failure
      }
      throw new ApiError(msg, res.status);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
  streamStudio: async (
    payload: Record<string, unknown>,
    handlers: {
      onMeta?: (meta: { mode?: string; sources_json?: unknown[] | null; thinking_level?: string }) => void;
      onDelta?: (chunk: string) => void;
      onDone?: (data: {
        mode?: string;
        model?: string;
        content: string;
        follow_ups?: string[];
        sources_json?: unknown[] | null;
      }) => void;
      signal?: AbortSignal;
    }
  ) => {
    const token = getToken();
    const res = await fetch(`${API_BASE}/studio/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(payload),
      signal: handlers.signal,
    });

    if (!res.ok || !res.body) {
      let msg = `Studio stream failed (${res.status})`;
      try {
        const err = await res.json();
        if (err?.detail) msg = String(err.detail);
      } catch {
        // ignore JSON parse failure
      }
      if (res.status === 401) localStorage.removeItem('studymate_token');
      throw new ApiError(msg, res.status);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const parts = buffer.split('\n\n');
      buffer = parts.pop() ?? '';

      for (const part of parts) {
        const line = part.trim();
        if (!line.startsWith('data:')) continue;
        const rawJson = line.slice(5).trim();
        if (!rawJson) continue;
        const event = JSON.parse(rawJson) as {
          type?: string;
          mode?: string;
          model?: string;
          sources_json?: unknown[] | null;
          thinking_level?: string;
          text?: string;
          content?: string;
          follow_ups?: string[];
          status?: number;
          detail?: string;
        };
        if (event.type === 'meta' && handlers.onMeta) {
          handlers.onMeta({
            mode: event.mode,
            sources_json: event.sources_json,
            thinking_level: event.thinking_level,
          });
        } else if (event.type === 'delta' && handlers.onDelta && event.text) {
          handlers.onDelta(event.text);
        } else if (event.type === 'done' && handlers.onDone) {
          handlers.onDone({
            mode: event.mode,
            model: event.model,
            content: event.content || '',
            follow_ups: event.follow_ups || [],
            sources_json: event.sources_json,
          });
        } else if (event.type === 'error') {
          throw new ApiError(event.detail || 'AI stream error', event.status || 502);
        }
      }
    }
  },
  streamChat: async (
    payload: Record<string, unknown>,
    handlers: {
      onMeta?: (meta: { session_id: number; sources_json?: unknown[] | null; thinking_level?: string }) => void;
      onDelta?: (chunk: string) => void;
      onDone?: (data: { session_id: number; assistant_message: unknown }) => void;
      signal?: AbortSignal;
    }
  ) => {
    const token = getToken();
    const res = await fetch(`${API_BASE}/chat/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(payload),
      signal: handlers.signal,
    });

    if (!res.ok || !res.body) {
      let msg = `Stream failed (${res.status})`;
      try {
        const err = await res.json();
        if (err?.detail) msg = String(err.detail);
      } catch {
        // ignore JSON parse failure
      }
      if (res.status === 401) {
        localStorage.removeItem('studymate_token');
      }
      throw new ApiError(msg, res.status);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const parts = buffer.split('\n\n');
      buffer = parts.pop() ?? '';

      for (const part of parts) {
        const line = part.trim();
        if (!line.startsWith('data:')) continue;
        const rawJson = line.slice(5).trim();
        if (!rawJson) continue;
        const event = JSON.parse(rawJson) as {
          type?: string;
          session_id?: number;
          sources_json?: unknown[] | null;
          thinking_level?: string;
          text?: string;
          assistant_message?: unknown;
          status?: number;
          detail?: string;
        };
        if (event.type === 'meta' && handlers.onMeta && typeof event.session_id === 'number') {
          handlers.onMeta({
            session_id: event.session_id,
            sources_json: event.sources_json,
            thinking_level: event.thinking_level,
          });
        } else if (event.type === 'delta' && handlers.onDelta && event.text) {
          handlers.onDelta(event.text);
        } else if (event.type === 'done' && handlers.onDone && typeof event.session_id === 'number') {
          handlers.onDone({ session_id: event.session_id, assistant_message: event.assistant_message });
        } else if (event.type === 'error') {
          throw new ApiError(event.detail || 'AI stream error', event.status || 502);
        }
      }
    }
  },
};
