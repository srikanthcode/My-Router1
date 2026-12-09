"use client";

import { useEffect, useRef } from "react";

export interface DashboardEventPayload {
  id?: string;
  type: string;
  timestamp?: string;
  data: Record<string, any>;
}

type EventListener = (event: DashboardEventPayload) => void;

const MAX_CONSECUTIVE_SSE_ERRORS = 4;
const BASE_BACKOFF_MS = 5000;
const MAX_BACKOFF_MS = 60_000;
const FALLBACK_POLL_MS = 30_000;

function resolveEventStreamUrl(): string {
  const publicApi = (process.env.NEXT_PUBLIC_API_URL || "")
    .trim()
    .replace(/\/v1\/?$/i, "")
    .replace(/\/+$/, "");
  if (publicApi && !publicApi.includes("127.0.0.1") && !publicApi.includes("localhost")) {
    return `${publicApi}/dashboard/events`;
  }
  return "/api/dashboard/events";
}

class EventManager {
  private es: EventSource | null = null;
  private listeners = new Set<EventListener>();
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private fallbackPollTimer: ReturnType<typeof setInterval> | null = null;
  private isConnecting = false;
  private consecutiveErrors = 0;
  private openedAt = 0;

  public subscribe(fn: EventListener) {
    this.listeners.add(fn);
    if (!this.es && !this.isConnecting && !this.fallbackPollTimer && typeof window !== "undefined") {
      this.connect();
    }
    return () => {
      this.listeners.delete(fn);
      if (this.listeners.size === 0) {
        this.disconnect();
      }
    };
  }

  private emit(payload: DashboardEventPayload) {
    for (const l of this.listeners) {
      try {
        l(payload);
      } catch {
        // Ignore subscriber errors
      }
    }
  }

  private startFallbackPolling() {
    if (this.fallbackPollTimer || typeof window === "undefined") return;
    this.fallbackPollTimer = setInterval(() => {
      if (this.listeners.size === 0) return;
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      this.emit({ type: "usage.request.completed", data: { source: "poll" } });
    }, FALLBACK_POLL_MS);
  }

  private connect() {
    if (typeof window === "undefined" || this.listeners.size === 0) return;
    if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
    this.isConnecting = true;
    try {
      this.es = new EventSource(resolveEventStreamUrl(), { withCredentials: true });

      const handleEvent = (type: string, e: MessageEvent) => {
        this.consecutiveErrors = 0;
        try {
          const data = JSON.parse(e.data);
          this.emit({ id: e.lastEventId, type, data });
        } catch {
          // Ignore parse errors
        }
      };

      const eventTypes = [
        "system.connected",
        "wallet.balance.updated",
        "wallet.reservation.created",
        "wallet.reservation.released",
        "payment.completed",
        "payment.failed",
        "ledger.entry.created",
        "usage.request.started",
        "usage.request.completed",
        "usage.request.failed",
      ];

      for (const t of eventTypes) {
        this.es.addEventListener(t, (e: any) => handleEvent(t, e));
      }

      this.es.onopen = () => {
        this.isConnecting = false;
        this.openedAt = Date.now();
        this.consecutiveErrors = 0;
      };

      this.es.onerror = () => {
        this.isConnecting = false;
        const stayedOpenMs = this.openedAt > 0 ? Date.now() - this.openedAt : 0;
        if (this.es) {
          this.es.close();
          this.es = null;
        }
        if (stayedOpenMs > 15_000) {
          // Cleanly rotated connection (e.g. serverless maxDuration) -> reset error streak with moderate delay
          this.consecutiveErrors = 1;
        } else {
          this.consecutiveErrors += 1;
        }
        if (this.listeners.size === 0) return;
        if (this.consecutiveErrors >= MAX_CONSECUTIVE_SSE_ERRORS) {
          this.startFallbackPolling();
          return;
        }
        if (!this.reconnectTimer) {
          const delay = Math.min(MAX_BACKOFF_MS, BASE_BACKOFF_MS * Math.pow(2, Math.max(0, this.consecutiveErrors - 1)));
          this.reconnectTimer = setTimeout(() => {
            this.reconnectTimer = null;
            this.connect();
          }, delay);
        }
      };
    } catch {
      this.isConnecting = false;
      this.startFallbackPolling();
    }
  }

  private disconnect() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.fallbackPollTimer) {
      clearInterval(this.fallbackPollTimer);
      this.fallbackPollTimer = null;
    }
    if (this.es) {
      this.es.close();
      this.es = null;
    }
    this.isConnecting = false;
    this.consecutiveErrors = 0;
  }
}

export const eventManager = new EventManager();

export function useDashboardEvents(onEvent?: EventListener) {
  const handlerRef = useRef(onEvent);
  handlerRef.current = onEvent;

  useEffect(() => {
    if (!handlerRef.current) return;
    return eventManager.subscribe((evt) => {
      handlerRef.current?.(evt);
    });
  }, []);
}
