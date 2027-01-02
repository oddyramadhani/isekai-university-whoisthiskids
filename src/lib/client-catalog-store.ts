"use client";

import type { PreviewCharacter } from "../data/preview-data.ts";
import {
  decodeSearchIndexTuple,
  queryIndexedRecords,
  type CatalogIndexMetaDTO,
  type CatalogIndexShardDTO,
  type IndexedCharacterRecord,
  type LocalCatalogQueryOptions,
  type LocalCatalogQueryResult,
  type SearchIndexTuple,
} from "./catalog-index.ts";

const IDB_NAME = "isekai-catalog-index-v1";
const IDB_STORE = "snapshots";
const IDB_KEY = "active";
const IDB_VERSION = 1;
const META_TTL_MS = 5 * 60_000;
const SHARD_FETCH_CONCURRENCY = 4;

interface StoredCatalogSnapshot {
  version: string;
  meta: CatalogIndexMetaDTO;
  tuples: SearchIndexTuple[];
}

export interface ClientCatalogQueryResponse {
  totalInDatabase: number;
  totalMatched: number;
  uniqueSeries: string[];
  characters: PreviewCharacter[];
}

interface WorkerHydrateResponse {
  id: number;
  ok: true;
  count: number;
}

interface WorkerQueryResponse {
  id: number;
  ok: true;
  result: LocalCatalogQueryResult;
}

interface WorkerErrorResponse {
  id: number;
  ok: false;
  error: string;
}

type WorkerResponse =
  | WorkerHydrateResponse
  | WorkerQueryResponse
  | WorkerErrorResponse;

/**
 * Inline Web Worker script that decodes SearchIndexTuple rows and executes
 * exact parity matching & scoring with `queryIndexedRecords` in catalog-index.ts
 * off the main UI thread.
 */
const WORKER_SOURCE = String.raw`
"use strict";
const DEFAULT_CATEGORY_LABELS = {
  "game-anime": "Game Anime Style",
  "vtuber": "Streamer / VTuber",
  "meme-anime": "Anime & Kultur Jepang",
  "anime-japan": "Anime & Kultur Jepang",
};

let records = [];

function normalizeSearchText(raw) {
  if (!raw) return "";
  let s = String(raw);
  if (/[^\x00-\x7F]/.test(s)) {
    s = s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }
  return s
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeCatKey(raw) {
  if (raw === "game-anime" || raw === "vtuber" || raw === "anime-japan") {
    return raw;
  }
  if (raw === "meme-anime") return "anime-japan";
  return "all";
}

function decodeTuple(tuple) {
  const category = tuple[5];
  const name = tuple[1];
  const origin = tuple[3];
  const normHaystack = tuple[11] || "";
  const normOrigin = tuple[12] || "";
  const normName = normalizeSearchText(name);
  const char = {
    id: tuple[0],
    name: name,
    aliases: Array.isArray(tuple[2]) ? tuple[2] : [],
    origin: origin,
    mediaType: tuple[4],
    category: category,
    categoryLabel:
      tuple[13] != null
        ? tuple[13]
        : DEFAULT_CATEGORY_LABELS[category] || "Anime & Kultur Jepang",
    kanjiMark: tuple[6],
    traits: Array.isArray(tuple[7]) ? tuple[7] : [],
    factSheet: name + " dari " + origin + ".",
    crestTone: tuple[8],
    previewRating: Number(tuple[9]) || 80,
    imageUrl: tuple[10] != null ? tuple[10] : undefined,
  };
  return {
    char: char,
    normName: normName,
    normOrigin: normOrigin,
    normHaystack: normHaystack,
  };
}

function queryRecords(opts) {
  const o = opts || {};
  const normSearch = normalizeSearchText(o.search || "");
  const searchTokens = normSearch ? normSearch.split(" ").filter(Boolean) : [];
  const normSeries = normalizeSearchText(o.series || "");
  const seriesTokens = normSeries ? normSeries.split(" ").filter(Boolean) : [];
  const normCat = normalizeCatKey(o.category);

  let allowedSet = null;
  if (Array.isArray(o.allowedCategories) && o.allowedCategories.length > 0) {
    const set = new Set();
    for (let i = 0; i < o.allowedCategories.length; i++) {
      const c = normalizeCatKey(o.allowedCategories[i]);
      if (c !== "all") set.add(c);
    }
    if (set.size > 0) allowedSet = set;
  }

  let idSet = null;
  if (Array.isArray(o.ids) && o.ids.length > 0) {
    const set = new Set();
    for (let i = 0; i < o.ids.length; i++) {
      const trimmed = String(o.ids[i] || "").trim();
      if (trimmed) set.add(trimmed);
    }
    if (set.size > 0) idSet = set;
  }

  const offset = Math.max(0, o.offset || 0);
  const limit = Math.max(1, Math.min(500, o.limit == null ? 60 : o.limit));

  const matched = [];
  for (let i = 0; i < records.length; i++) {
    const rec = records[i];
    if (idSet && !idSet.has(rec.char.id)) continue;

    const itemCat = normalizeCatKey(rec.char.category);
    if (allowedSet && !allowedSet.has(itemCat)) continue;
    if (normCat !== "all" && itemCat !== normCat) continue;

    if (normSeries) {
      if (!rec.normOrigin.includes(normSeries)) {
        let allSeriesTokens = seriesTokens.length > 0;
        for (let t = 0; t < seriesTokens.length; t++) {
          if (!rec.normOrigin.includes(seriesTokens[t])) {
            allSeriesTokens = false;
            break;
          }
        }
        if (!allSeriesTokens) continue;
      }
    }

    if (normSearch) {
      if (!rec.normHaystack.includes(normSearch)) {
        if (searchTokens.length <= 1) continue;
        let allTokens = true;
        for (let t = 0; t < searchTokens.length; t++) {
          if (!rec.normHaystack.includes(searchTokens[t])) {
            allTokens = false;
            break;
          }
        }
        if (!allTokens) continue;
      }
    }

    matched.push(rec);
  }

  if (normSearch && matched.length > 1) {
    const scoreRecord = (rec) => {
      if (rec.normName === normSearch) return 400;
      if (
        rec.normOrigin === normSearch ||
        rec.normOrigin.startsWith(normSearch + " ")
      ) {
        return 350;
      }
      if (rec.normName.startsWith(normSearch)) return 300;
      if (rec.normOrigin.includes(normSearch)) return 260;
      if (rec.normName.includes(normSearch)) return 220;
      return 100;
    };
    matched.sort((a, b) => {
      const diff = scoreRecord(b) - scoreRecord(a);
      if (diff !== 0) return diff;
      return (
        b.char.previewRating - a.char.previewRating ||
        a.char.name.localeCompare(b.char.name)
      );
    });
  }

  const slice = matched.slice(offset, offset + limit);
  const characters = new Array(slice.length);
  for (let i = 0; i < slice.length; i++) {
    characters[i] = slice[i].char;
  }
  return {
    totalMatched: matched.length,
    characters: characters,
  };
}

self.onmessage = function (ev) {
  const msg = ev.data;
  if (!msg || typeof msg !== "object") return;
  const id = msg.id;
  try {
    if (msg.type === "hydrate") {
      const tuples = Array.isArray(msg.tuples) ? msg.tuples : [];
      const next = new Array(tuples.length);
      for (let i = 0; i < tuples.length; i++) {
        next[i] = decodeTuple(tuples[i]);
      }
      records = next;
      self.postMessage({ id: id, ok: true, count: records.length });
      return;
    }
    if (msg.type === "query") {
      const result = queryRecords(msg.opts);
      self.postMessage({ id: id, ok: true, result: result });
      return;
    }
    self.postMessage({ id: id, ok: false, error: "Unknown message type" });
  } catch (err) {
    self.postMessage({
      id: id,
      ok: false,
      error: err && err.message ? String(err.message) : "Worker error",
    });
  }
};
`;

let cachedMeta: CatalogIndexMetaDTO | null = null;
let metaFetchedAt = 0;
let hydratedVersion: string | null = null;
let hydratedCount = 0;
let catalogReady = false;
let inflightWarm: Promise<CatalogIndexMetaDTO | null> | null = null;

let searchWorker: Worker | null = null;
let workerBlobUrl: string | null = null;
let workerDisabled = false;
let nextWorkerReqId = 1;
const pendingWorkerRequests = new Map<
  number,
  { resolve: (res: WorkerResponse) => void; reject: (err: Error) => void }
>();

let fallbackRecords: IndexedCharacterRecord[] | null = null;

function isValidMeta(raw: unknown): raw is CatalogIndexMetaDTO {
  if (!raw || typeof raw !== "object") return false;
  const candidate = raw as Partial<CatalogIndexMetaDTO>;
  return (
    typeof candidate.version === "string" &&
    candidate.version.length > 0 &&
    typeof candidate.total === "number" &&
    Number.isFinite(candidate.total) &&
    candidate.total >= 0 &&
    typeof candidate.shardCount === "number" &&
    Number.isInteger(candidate.shardCount) &&
    candidate.shardCount >= 0 &&
    candidate.shardCount <= 500 &&
    Array.isArray(candidate.uniqueSeries)
  );
}

function isValidTupleArray(
  raw: unknown,
  expectedTotal: number
): raw is SearchIndexTuple[] {
  if (!Array.isArray(raw)) return false;
  if (expectedTotal > 0 && raw.length === 0) return false;
  if (raw.length > 0) {
    const first = raw[0];
    if (
      !Array.isArray(first) ||
      typeof first[0] !== "string" ||
      typeof first[1] !== "string"
    ) {
      return false;
    }
  }
  return true;
}

function openCatalogDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || typeof indexedDB === "undefined") {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        try {
          const db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) {
            db.createObjectStore(IDB_STORE);
          }
        } catch {
          // Ignore upgrade errors in restricted browsers
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readSnapshotFromIdb(): Promise<StoredCatalogSnapshot | null> {
  const db = await openCatalogDb();
  if (!db) return null;
  try {
    return await new Promise<StoredCatalogSnapshot | null>((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, "readonly");
        const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
        req.onsuccess = () => {
          const val = req.result;
          if (
            val &&
            typeof val === "object" &&
            typeof (val as StoredCatalogSnapshot).version === "string" &&
            Array.isArray((val as StoredCatalogSnapshot).tuples)
          ) {
            resolve(val as StoredCatalogSnapshot);
            return;
          }
          resolve(null);
        };
        req.onerror = () => resolve(null);
        tx.onabort = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  } catch {
    return null;
  } finally {
    try {
      db.close();
    } catch {
      // Ignore close errors
    }
  }
}

async function writeSnapshotToIdb(
  snapshot: StoredCatalogSnapshot
): Promise<void> {
  const db = await openCatalogDb();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, "readwrite");
        tx.objectStore(IDB_STORE).put(snapshot, IDB_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      } catch {
        resolve();
      }
    });
  } catch {
    // Ignore Safari private mode / quota errors
  } finally {
    try {
      db.close();
    } catch {
      // Ignore close errors
    }
  }
}

function teardownWorker(disablePermanently: boolean): void {
  if (disablePermanently) {
    workerDisabled = true;
  }
  if (searchWorker) {
    try {
      searchWorker.terminate();
    } catch {
      // Ignore terminate errors
    }
    searchWorker = null;
  }
  if (workerBlobUrl && typeof URL !== "undefined") {
    try {
      URL.revokeObjectURL(workerBlobUrl);
    } catch {
      // Ignore revoke errors
    }
    workerBlobUrl = null;
  }
  if (pendingWorkerRequests.size > 0) {
    const err = new Error("Catalog search worker terminated");
    for (const pending of pendingWorkerRequests.values()) {
      pending.reject(err);
    }
    pendingWorkerRequests.clear();
  }
}

function ensureWorker(): Worker | null {
  if (workerDisabled) return null;
  if (searchWorker) return searchWorker;
  if (
    typeof Worker === "undefined" ||
    typeof Blob === "undefined" ||
    typeof URL === "undefined" ||
    typeof URL.createObjectURL !== "function"
  ) {
    workerDisabled = true;
    return null;
  }

  try {
    const blob = new Blob([WORKER_SOURCE], { type: "application/javascript" });
    const url = URL.createObjectURL(blob);
    workerBlobUrl = url;
    const worker = new Worker(url);
    worker.onmessage = (ev: MessageEvent<WorkerResponse>) => {
      const msg = ev.data;
      if (!msg || typeof msg !== "object" || typeof msg.id !== "number") return;
      const pending = pendingWorkerRequests.get(msg.id);
      if (!pending) return;
      pendingWorkerRequests.delete(msg.id);
      pending.resolve(msg);
    };
    worker.onerror = () => {
      teardownWorker(true);
    };
    worker.onmessageerror = () => {
      teardownWorker(true);
    };
    searchWorker = worker;
    return worker;
  } catch {
    teardownWorker(true);
    return null;
  }
}

function sendWorkerRequest(
  payload: Record<string, unknown>
): Promise<WorkerResponse> {
  const worker = ensureWorker();
  if (!worker) {
    return Promise.reject(new Error("Web Worker unavailable"));
  }
  const id = nextWorkerReqId++;
  return new Promise<WorkerResponse>((resolve, reject) => {
    pendingWorkerRequests.set(id, { resolve, reject });
    try {
      worker.postMessage({ ...payload, id });
    } catch (err) {
      pendingWorkerRequests.delete(id);
      teardownWorker(true);
      reject(err instanceof Error ? err : new Error("Worker postMessage failed"));
    }
  });
}

async function hydrateEngine(tuples: SearchIndexTuple[]): Promise<boolean> {
  if (!workerDisabled) {
    try {
      const res = await sendWorkerRequest({ type: "hydrate", tuples });
      if (res.ok && "count" in res) {
        fallbackRecords = null;
        hydratedCount = res.count;
        if (workerBlobUrl && typeof URL !== "undefined") {
          try {
            URL.revokeObjectURL(workerBlobUrl);
          } catch {
            // Ignore revoke errors
          }
          workerBlobUrl = null;
        }
        return true;
      }
      teardownWorker(true);
    } catch {
      teardownWorker(true);
    }
  }

  try {
    const decoded = new Array<IndexedCharacterRecord>(tuples.length);
    for (let i = 0; i < tuples.length; i++) {
      decoded[i] = decodeSearchIndexTuple(tuples[i]);
    }
    fallbackRecords = decoded;
    hydratedCount = decoded.length;
    return true;
  } catch {
    fallbackRecords = null;
    hydratedCount = 0;
    return false;
  }
}

async function fetchCatalogMeta(): Promise<CatalogIndexMetaDTO | null> {
  try {
    const res = await fetch("/api/characters/index", { method: "GET" });
    if (!res.ok) return null;
    const data: unknown = await res.json();
    if (!isValidMeta(data)) return null;
    return data;
  } catch {
    return null;
  }
}

async function fetchShardFromUrl(
  url: string,
  expectedVersion: string
): Promise<SearchIndexTuple[] | null> {
  try {
    const res = await fetch(url, { method: "GET" });
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<CatalogIndexShardDTO>;
    if (!data || !Array.isArray(data.tuples)) return null;
    if (
      typeof data.version === "string" &&
      data.version.length > 0 &&
      data.version !== expectedVersion
    ) {
      return null;
    }
    return data.tuples;
  } catch {
    return null;
  }
}

async function fetchSingleShard(
  meta: CatalogIndexMetaDTO,
  shardIndex: number
): Promise<SearchIndexTuple[] | null> {
  const apiUrl = `/api/characters/index?shard=${shardIndex}&v=${encodeURIComponent(
    meta.version
  )}`;
  const snapshotBase =
    typeof meta.snapshotBaseUrl === "string"
      ? meta.snapshotBaseUrl.trim().replace(/\/+$/, "")
      : "";
  if (snapshotBase) {
    const snapshotUrl = `${snapshotBase}/shard-${shardIndex}.json`;
    const fromSnapshot = await fetchShardFromUrl(snapshotUrl, meta.version);
    if (fromSnapshot) return fromSnapshot;
  }
  return fetchShardFromUrl(apiUrl, meta.version);
}

async function fetchAllShards(
  meta: CatalogIndexMetaDTO
): Promise<SearchIndexTuple[] | null> {
  if (meta.shardCount === 0) return [];
  const shardResults: Array<SearchIndexTuple[] | null> = new Array(
    meta.shardCount
  ).fill(null);
  let nextShard = 0;
  let failed = false;

  const workerCount = Math.min(SHARD_FETCH_CONCURRENCY, meta.shardCount);
  const runners: Array<Promise<void>> = [];
  for (let w = 0; w < workerCount; w++) {
    runners.push(
      (async () => {
        while (!failed) {
          const idx = nextShard++;
          if (idx >= meta.shardCount) return;
          const tuples = await fetchSingleShard(meta, idx);
          if (!tuples) {
            failed = true;
            return;
          }
          shardResults[idx] = tuples;
        }
      })()
    );
  }

  await Promise.all(runners);
  if (failed) return null;

  const merged: SearchIndexTuple[] = [];
  for (let i = 0; i < shardResults.length; i++) {
    const part = shardResults[i];
    if (!part) return null;
    for (let j = 0; j < part.length; j++) {
      merged.push(part[j]);
    }
  }
  return merged;
}

export function isClientCatalogReady(): boolean {
  return catalogReady && cachedMeta !== null;
}

export function getClientCatalogMeta(): CatalogIndexMetaDTO | null {
  return cachedMeta;
}

export function warmClientCatalogIndex(): Promise<CatalogIndexMetaDTO | null> {
  if (typeof window === "undefined" || typeof fetch !== "function") {
    return Promise.resolve(null);
  }
  if (inflightWarm) {
    return inflightWarm;
  }
  if (
    catalogReady &&
    cachedMeta &&
    Date.now() - metaFetchedAt < META_TTL_MS
  ) {
    return Promise.resolve(cachedMeta);
  }

  const run = (async (): Promise<CatalogIndexMetaDTO | null> => {
    const meta = await fetchCatalogMeta();
    if (!meta) {
      return catalogReady ? cachedMeta : null;
    }

    cachedMeta = meta;
    metaFetchedAt = Date.now();

    if (catalogReady && hydratedVersion === meta.version) {
      return meta;
    }

    let tuples: SearchIndexTuple[] | null = null;
    const idbSnapshot = await readSnapshotFromIdb();
    if (
      idbSnapshot &&
      idbSnapshot.version === meta.version &&
      isValidTupleArray(idbSnapshot.tuples, meta.total)
    ) {
      tuples = idbSnapshot.tuples;
    } else {
      tuples = await fetchAllShards(meta);
      if (!tuples || !isValidTupleArray(tuples, meta.total)) {
        return catalogReady ? cachedMeta : null;
      }
      void writeSnapshotToIdb({
        version: meta.version,
        meta,
        tuples,
      });
    }

    const hydrated = await hydrateEngine(tuples);
    if (!hydrated) {
      return null;
    }

    hydratedVersion = meta.version;
    catalogReady = true;
    return meta;
  })().finally(() => {
    inflightWarm = null;
  });

  inflightWarm = run;
  return run;
}

export async function queryClientCatalog(
  opts: LocalCatalogQueryOptions
): Promise<ClientCatalogQueryResponse | null> {
  if (!catalogReady || !cachedMeta) {
    return null;
  }

  const meta = cachedMeta;

  if (searchWorker && !workerDisabled) {
    try {
      const res = await sendWorkerRequest({ type: "query", opts });
      if (res.ok && "result" in res) {
        return {
          totalInDatabase: meta.total || hydratedCount,
          totalMatched: res.result.totalMatched,
          uniqueSeries: [...meta.uniqueSeries],
          characters: res.result.characters,
        };
      }
      teardownWorker(true);
      catalogReady = false;
      return null;
    } catch {
      teardownWorker(true);
      catalogReady = false;
      return null;
    }
  }

  if (fallbackRecords) {
    try {
      const res = queryIndexedRecords(fallbackRecords, opts);
      return {
        totalInDatabase: meta.total || hydratedCount,
        totalMatched: res.totalMatched,
        uniqueSeries: [...meta.uniqueSeries],
        characters: res.characters,
      };
    } catch {
      return null;
    }
  }

  return null;
}
