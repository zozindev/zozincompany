import type { BootstrapPayload, CompanyState, ServerEvent } from "../../shared/types";

const sessionToken = window.zozinDesktop?.sessionToken || "";

function headers(input?: HeadersInit): HeadersInit {
  return {
    "Content-Type": "application/json",
    ...(sessionToken ? { "X-Zozin-Session": sessionToken } : {}),
    ...input
  };
}

export async function api<T>(url: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(url, { ...options, headers: headers(options.headers) });
  const data = (await response.json()) as T & { error?: string };
  if (!response.ok) throw new Error(data.error || `요청 실패 (${response.status})`);
  return data;
}

export function getBootstrap(): Promise<BootstrapPayload> {
  return api<BootstrapPayload>("/api/bootstrap");
}

export function connectEvents(onEvent: (event: ServerEvent) => void): () => void {
  const query = sessionToken ? `?session=${encodeURIComponent(sessionToken)}` : "";
  const source = new EventSource(`/api/events${query}`);
  source.onmessage = (message) => {
    try {
      onEvent(JSON.parse(message.data) as ServerEvent);
    } catch {
      // Ignore malformed local events and continue listening.
    }
  };
  return () => source.close();
}

export function stateFromResponse(value: unknown): CompanyState | undefined {
  if (!value || typeof value !== "object") return undefined;
  const record = value as Record<string, unknown>;
  if (record.schemaVersion === 1) return value as CompanyState;
  if (record.state && typeof record.state === "object") return record.state as CompanyState;
  return undefined;
}

export function post<T>(url: string, body?: unknown): Promise<T> {
  return api<T>(url, {
    method: "POST",
    body: body === undefined ? undefined : JSON.stringify(body)
  });
}

export function patch<T>(url: string, body: unknown): Promise<T> {
  return api<T>(url, { method: "PATCH", body: JSON.stringify(body) });
}
