const API_BASE = import.meta.env.VITE_API_URL || 'http://127.0.0.1:4000/api';

export type Unsubscribe = () => void;

export interface CollectionRef {
  kind: 'collection';
  name: string;
}

export interface QueryRef {
  kind: 'query';
  name: string;
  orderByField?: string;
  orderDir?: 'asc' | 'desc';
  limitCount?: number;
}

export interface DocRef {
  kind: 'doc';
  collectionName: string;
  id: string;
}

export type QueryConstraint =
  | { kind: 'orderBy'; field: string; dir: 'asc' | 'desc' }
  | { kind: 'limit'; count: number };

export const mongoDb = { provider: 'mongodb', apiBase: API_BASE };

export function collection(_db: unknown, name: string): CollectionRef {
  return { kind: 'collection', name };
}

export function doc(_db: unknown, collectionName: string, id: string): DocRef {
  return { kind: 'doc', collectionName, id: String(id) };
}

export function orderBy(field: string, dir: 'asc' | 'desc' = 'asc'): QueryConstraint {
  return { kind: 'orderBy', field, dir };
}

export function limit(count: number): QueryConstraint {
  return { kind: 'limit', count };
}

export function query(colRef: CollectionRef, ...constraints: QueryConstraint[]): QueryRef {
  const q: QueryRef = { kind: 'query', name: colRef.name };
  for (const c of constraints) {
    if (c.kind === 'orderBy') {
      q.orderByField = c.field;
      q.orderDir = c.dir;
    } else if (c.kind === 'limit') {
      q.limitCount = c.count;
    }
  }
  return q;
}

export function serverTimestamp() {
  return { __op: 'serverTimestamp' };
}

export function arrayUnion(...items: unknown[]) {
  return { __op: 'arrayUnion', items };
}

export function arrayRemove(...items: unknown[]) {
  return { __op: 'arrayRemove', items };
}

// Shared SSE connection for real-time updates across all active listeners
type Listener = (changedCollection: string) => void;
const listeners = new Set<Listener>();
let eventSource: EventSource | null = null;

function ensureStream() {
  if (eventSource || typeof EventSource === 'undefined') return;
  eventSource = new EventSource(`${API_BASE}/stream`);
  eventSource.onmessage = (evt) => {
    try {
      const msg = JSON.parse(evt.data);
      if (msg?.collection) {
        listeners.forEach((fn) => fn(msg.collection));
      }
    } catch {
      // Ignore malformed heartbeat messages
    }
  };
  eventSource.onerror = () => {
    // EventSource reconnects automatically
  };
}

function buildCollectionUrl(target: CollectionRef | QueryRef): string {
  const url = new URL(`${API_BASE}/collections/${encodeURIComponent(target.name)}`);
  if (target.kind === 'query') {
    if (target.orderByField) url.searchParams.set('orderByField', target.orderByField);
    if (target.orderDir) url.searchParams.set('orderDir', target.orderDir);
    if (target.limitCount !== undefined) url.searchParams.set('limitCount', String(target.limitCount));
  }
  return url.toString();
}

export function onSnapshot(
  target: CollectionRef | QueryRef | DocRef,
  onNext: (snapshot: any) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  let active = true;
  ensureStream();

  const targetCollection = target.kind === 'doc' ? target.collectionName : target.name;

  const fetchAndEmit = async () => {
    if (!active) return;
    try {
      if (target.kind === 'doc') {
        const res = await fetch(`${API_BASE}/collections/${encodeURIComponent(target.collectionName)}/${encodeURIComponent(target.id)}`);
        if (!active) return;
        if (res.status === 404) {
          onNext({ exists: () => false, id: target.id, data: () => undefined });
          return;
        }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        onNext({
          exists: () => Boolean(json.exists),
          id: target.id,
          data: () => json.data,
        });
      } else {
        const res = await fetch(buildCollectionUrl(target));
        if (!active) return;
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const items: any[] = await res.json();
        const docs = items.map((item) => ({
          id: String(item.id),
          data: () => item,
        }));
        onNext({
          size: docs.length,
          docs,
          forEach: (cb: (docSnap: { id: string; data: () => any }) => void) => {
            docs.forEach(cb);
          },
        });
      }
    } catch (err: any) {
      if (active && onError) onError(err);
    }
  };

  fetchAndEmit();

  const listener: Listener = (changedCollection) => {
    if (changedCollection === targetCollection) {
      fetchAndEmit();
    }
  };
  listeners.add(listener);

  return () => {
    active = false;
    listeners.delete(listener);
  };
}

export async function setDoc(docRef: DocRef, data: Record<string, any>): Promise<void> {
  const res = await fetch(`${API_BASE}/collections/${encodeURIComponent(docRef.collectionName)}/${encodeURIComponent(docRef.id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(err || `Failed to save document ${docRef.id}`);
  }
}

export async function updateDoc(docRef: DocRef, data: Record<string, any>): Promise<void> {
  const res = await fetch(`${API_BASE}/collections/${encodeURIComponent(docRef.collectionName)}/${encodeURIComponent(docRef.id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(err || `Failed to update document ${docRef.id}`);
  }
}

export async function deleteDoc(docRef: DocRef): Promise<void> {
  const res = await fetch(`${API_BASE}/collections/${encodeURIComponent(docRef.collectionName)}/${encodeURIComponent(docRef.id)}`, {
    method: 'DELETE',
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(err || `Failed to delete document ${docRef.id}`);
  }
}

export async function addDoc(colRef: CollectionRef, data: Record<string, any>): Promise<{ id: string }> {
  const res = await fetch(`${API_BASE}/collections/${encodeURIComponent(colRef.name)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(err || `Failed to add document to ${colRef.name}`);
  }
  return res.json();
}
