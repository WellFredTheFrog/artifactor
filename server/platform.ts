import type { Browser } from "playwright-core";
import type { PageHub } from "./hub.ts";

/**
 * Everything the service needs from the machine it runs on. There are two implementations:
 * server/node.ts (one process, one folder) and server/worker.ts (Cloudflare). The rest of the
 * server only knows this file, so a new host means writing one more of these.
 */
export type Row = Record<string, any>;
/** SQLite's dialect, `?` placeholders. Matches Cloudflare D1, so writes that belong together go in one batch. */
export interface Db {
  q<T = Row>(sql: string, params?: unknown[]): Promise<T[]>;
  batch(statements: [sql: string, params?: unknown[]][]): Promise<void>;
}
/** Bytes by name. Names are content hashes, so a put never changes what's there. */
export interface Blobs {
  has(key: string): Promise<boolean>;
  put(key: string, data: Uint8Array): Promise<void>;
  get(key: string): Promise<Uint8Array | null>;
  remove(key: string): Promise<void>;
}
/** The hub's methods as seen from outside: always async, and errors arrive as values so they survive the trip. */
export type HubCalls = Pick<PageHub, "query" | "write" | "collections" | "notify" | "configure" | "wipe" | "here">;
export type HubStub = { [K in keyof HubCalls]: (...a: Parameters<HubCalls[K]>) => Promise<Awaited<ReturnType<HubCalls[K]>>> };

export interface Platform {
  db: Db;
  blobs: Blobs;
  hub(pageId: string): HubStub;
  /** A real browser for proofing, exports and brand import. Null when the host has none; everything else still works. */
  browser(): Promise<{ browser: Browser; done(): Promise<void>; local: boolean } | null>;
  mail(to: string, subject: string, text: string): Promise<void>;
  /** True when mail really goes out. When it doesn't, sign-in codes are shown on screen. */
  mailWorks: boolean;
  /** Built files: the in-page runtime, the kits, the web app. */
  asset(path: string): Promise<{ body: Uint8Array; tag: string } | null>;
  /** Work that may finish after the response. */
  defer(work: Promise<unknown>): void;
  /** Refuses hostnames that lead inside the host's own network. */
  publicHost(hostname: string): Promise<boolean>;
  /** fetch, for addresses that strangers choose. It can't be led into the host's own network. */
  outside(url: string | URL, init?: RequestInit): Promise<Response>;
}

let current: Platform | undefined;
export const setPlatform = (p: Platform) => void (current = p);
export const platform = () => current ?? (() => { throw new Error("The platform isn't set up yet."); })();

export const q = <T = Row>(sql: string, params: unknown[] = []) => platform().db.q<T>(sql, params);
export const one = async <T = Row>(sql: string, params: unknown[] = []) => (await platform().db.q<T>(sql, params))[0] as T | undefined;
export const batch = (statements: [string, unknown[]?][]) => platform().db.batch(statements);
export const J = JSON.stringify as (v: unknown) => string;
export const hub = (id: string) => platform().hub(id);
export const defer = (work: Promise<unknown>) => platform().defer(work.catch((e) => console.error("background:", e)));
