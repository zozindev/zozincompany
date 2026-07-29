import { startTransition, useCallback, useEffect, useState } from "react";
import type {
  BootstrapPayload,
  CodexModel,
  CompanyState,
  RuntimeStatus,
  ServerEvent
} from "../../shared/types";
import { connectEvents, getBootstrap, stateFromResponse } from "../lib/api";

const initialRuntime: RuntimeStatus = {
  codexAvailable: false,
  codexMode: "starting",
  codexDetail: "Codex 연결 확인 중",
  activeTurns: 0,
  queuedItems: 0,
  writableProjects: []
};

export function useCompany() {
  const [state, setState] = useState<CompanyState | null>(null);
  const [runtime, setRuntime] = useState<RuntimeStatus>(initialRuntime);
  const [models, setModels] = useState<CodexModel[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const bootstrap: BootstrapPayload = await getBootstrap();
      startTransition(() => {
        setState(bootstrap.state);
        setRuntime(bootstrap.runtime);
        setModels(bootstrap.models);
        setError("");
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    return connectEvents((event: ServerEvent) => {
      if (event.type === "state.updated") {
        const nextState = stateFromResponse(event.payload);
        if (nextState) startTransition(() => setState(nextState));
      }
      if (event.type === "runtime.updated") {
        const next = event.payload as { activeTurns?: number; queuedItems?: number };
        setRuntime((current) => ({ ...current, ...next }));
      }
      if (event.type === "runtime.codex") {
        const next = event.payload as { available: boolean; detail: string };
        setRuntime((current) => ({
          ...current,
          codexAvailable: next.available,
          codexMode: next.available ? "app-server" : "unavailable",
          codexDetail: next.detail
        }));
      }
    });
  }, [refresh]);

  const acceptResponse = useCallback((value: unknown) => {
    const nextState = stateFromResponse(value);
    if (nextState) startTransition(() => setState(nextState));
  }, []);

  return {
    state,
    runtime,
    models,
    error,
    loading,
    refresh,
    acceptResponse,
    setError
  };
}
