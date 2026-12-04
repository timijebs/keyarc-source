// Saving the exported XML so that repeat imports are painless.
//
// Rekordbox reads outside playlists from ONE xml file, whose path is set once in
// Preferences > Advanced > Database. A new file name on every save (or the browser's
// "KeyArc (1).xml") means going back into Preferences every time. So:
//  - The file is always called KeyArc.xml.
//  - Where the browser lets a page write to a file the person picked (Chrome, Edge, Opera:
//    the File System Access API), KeyArc remembers that file and saves over it next time.
//    Then Rekordbox only needs a refresh and an import. The file handle is kept in
//    IndexedDB, in this browser only, like the presets in localStorage.
//  - Everywhere else (Firefox, Safari): a normal download named KeyArc.xml.

export const EXPORT_FILE_NAME = 'KeyArc.xml';

/** replaced: saved over the remembered file. picked: saved to a file chosen just now. */
export type SaveMethod = 'replaced' | 'picked' | 'download';
export type SaveOutcome = { method: SaveMethod; fileName: string } | { method: 'cancelled' };

// The File System Access API isn't in TypeScript's DOM types yet, so keep these loose.
type PermissionMode = { mode: 'readwrite' };
type FileHandle = {
  kind: 'file';
  name: string;
  createWritable(): Promise<{ write(data: Blob): Promise<void>; close(): Promise<void> }>;
  queryPermission?(opts: PermissionMode): Promise<PermissionState>;
  requestPermission?(opts: PermissionMode): Promise<PermissionState>;
};
type SaveFilePicker = (opts: {
  suggestedName?: string;
  id?: string;
  types?: { description: string; accept: Record<string, string[]> }[];
}) => Promise<FileHandle>;

const DB_NAME = 'keyarc';
const STORE = 'files';
const KEY = 'export';

let remembered: FileHandle | null = null;

function picker(): SaveFilePicker | null {
  const fn = (globalThis as { showSaveFilePicker?: SaveFilePicker }).showSaveFilePicker;
  return typeof fn === 'function' ? fn.bind(globalThis) : null;
}

/** True when this browser can save over the same file again (Chrome, Edge). */
export function canSaveInPlace(): boolean {
  return picker() !== null && typeof indexedDB !== 'undefined';
}

function withStore<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB_NAME, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      try {
        const tx = db.transaction(STORE, mode);
        const req = run(tx.objectStore(STORE));
        tx.oncomplete = () => { db.close(); resolve(req.result); };
        tx.onerror = () => { db.close(); reject(tx.error); };
        tx.onabort = () => { db.close(); reject(tx.error); };
      } catch (err) {
        // e.g. DataCloneError: never leave the caller waiting
        db.close();
        reject(err);
      }
    };
  });
}

/** Load the remembered file (call once at start-up). Returns its name, or null. */
export async function loadSaveTarget(): Promise<string | null> {
  if (!canSaveInPlace()) return null;
  try {
    const h = await withStore<FileHandle | undefined>('readonly', s => s.get(KEY));
    remembered = h && h.kind === 'file' ? h : null;
  } catch {
    remembered = null; // storage blocked (private window etc.): just ask every time
  }
  return remembered?.name ?? null;
}

async function remember(h: FileHandle | null): Promise<void> {
  remembered = h;
  try {
    await withStore<unknown>('readwrite', s => (h ? s.put(h, KEY) : s.delete(KEY)) as IDBRequest<unknown>);
  } catch { /* not remembered across reloads; fine */ }
}

/** Forget the remembered file, so the next save asks where to save again. */
export function forgetSaveTarget(): Promise<void> {
  return remember(null);
}

async function canWrite(h: FileHandle): Promise<boolean> {
  const opts: PermissionMode = { mode: 'readwrite' };
  try {
    if ((await h.queryPermission?.(opts)) === 'granted') return true;
    return (await h.requestPermission?.(opts)) === 'granted';
  } catch {
    return false;
  }
}

async function write(h: FileHandle, blob: Blob): Promise<void> {
  const w = await h.createWritable();
  await w.write(blob);
  await w.close();
}

function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Save the XML. Must be called straight from a click: the permission prompt and the
 * file picker both need the click's user activation, so they come before the (possibly
 * slow) XML build in `makeBlob`.
 */
export async function saveXml(makeBlob: () => Blob, opts: { chooseNew?: boolean } = {}): Promise<SaveOutcome> {
  // Build at most once. Errors from the build itself are real export errors and go to the caller.
  let blob: Blob | null = null;
  const getBlob = () => (blob ??= makeBlob());

  const pick = picker();
  if (pick) {
    const last = opts.chooseNew ? null : remembered;
    if (last && (await canWrite(last))) {
      const b = getBlob();
      try {
        await write(last, b);
        return { method: 'replaced', fileName: last.name };
      } catch {
        // Moved or deleted since last time: ask where to save instead
      }
    }
    let h: FileHandle | null = null;
    try {
      h = await pick({
        suggestedName: remembered?.name ?? EXPORT_FILE_NAME,
        id: 'keyarc-export',
        types: [{ description: 'Rekordbox XML', accept: { 'application/xml': ['.xml'] } }],
      });
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return { method: 'cancelled' };
      // SecurityError (opened in a frame, or the click is too long ago) and the like:
      // fall through to a normal download
    }
    if (h) {
      await write(h, getBlob());
      await remember(h);
      return { method: 'picked', fileName: h.name };
    }
  }
  download(getBlob(), EXPORT_FILE_NAME);
  return { method: 'download', fileName: EXPORT_FILE_NAME };
}
