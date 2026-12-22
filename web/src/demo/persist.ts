import { type Attachment } from '../api';
import { db } from './store';
import { paintedVideoNote } from './media';
import { blobKeyOf, blobOf, registerBlob } from './blobs';

/**
 * Память витрины: состояние переживает перезагрузку. Сервера у витрины нет,
 * поэтому «база» лежит в IndexedDB этого браузера — и только в нём. Текст
 * хранится одной строкой JSON, файлы — отдельно и пишутся один раз: иначе
 * каждый лайк переписывал бы на диск все загруженные видео.
 *
 * Хранилище запрещено (приватное окно, квота) — витрина работает как раньше,
 * до перезагрузки: сохранение — удобство, а не условие запуска.
 */

/** Поменялись засев или форма `db` — прежнее сохранение больше не годится. */
const VERSION = 1;
const DB_NAME = 'duet-demo';
const MARK = 'demo-blob:';

type Saved = { version: number; json: string };

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('state');
      req.result.createObjectStore('blobs');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('IndexedDB занята'));
  });
}

const result = <T>(req: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

const committed = (tx: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });

/** Адреса blob: живут одну загрузку страницы — в сохранении вместо них ключи файлов. */
export function pack(): { json: string; keys: Set<string> } {
  const keys = new Set<string>();
  const json = JSON.stringify(db).replace(/blob:[^"\\]+/g, (url) => {
    const key = blobKeyOf(url);
    if (!key) return url;
    keys.add(key);
    return MARK + key;
  });
  return { json, keys };
}

/** Обратно: ключи — в новые адреса. Файл не нашёлся — пустой адрес, а не чужой. */
export function unpack(json: string, files: Map<string, Blob>) {
  const urls = new Map([...files].map(([key, blob]) => [key, registerBlob(blob, key)]));
  const text = json.replace(/demo-blob:([a-z0-9-]+)/g, (_, key: string) => urls.get(key) ?? '');
  Object.assign(db, JSON.parse(text));
}

let connection: IDBDatabase | null = null;
let lastJson = '';
let storedKeys = new Set<string>();
let saving = false;
let stopped = false;

/** Вернуть сохранённое; false — сохранять нечего или нечем, нужен засев. */
export async function restore(): Promise<boolean> {
  try {
    connection = await open();
    const tx = connection.transaction(['state', 'blobs']);
    const [saved, keys, files] = await Promise.all([
      result(tx.objectStore('state').get('db') as IDBRequest<Saved | undefined>),
      result(tx.objectStore('blobs').getAllKeys()),
      result(tx.objectStore('blobs').getAll() as IDBRequest<Blob[]>),
    ]);
    storedKeys = new Set(keys.map(String));
    if (saved?.version !== VERSION) return false;
    unpack(saved.json, new Map(files.map((f, i) => [String(keys[i]), f])));
    lastJson = saved.json;
    repaintVideoNotes();
    return true;
  } catch (err) {
    console.warn('Витрина: сохранение недоступно', err);
    return false;
  }
}

/** Страницу закрыли раньше, чем «кружок» засева дорисовался, — дорисовать. */
function repaintVideoNotes() {
  for (const m of db.messages) {
    if (m.attachment?.kind !== 'videonote' || m.attachment.url) continue;
    void paintedVideoNote(m.attachment.duration ?? 4).then((url) => {
      if (url) m.attachment = { ...(m.attachment as Attachment), url };
      else db.messages = db.messages.filter((x) => x.id !== m.id);
    });
  }
}

/** Записать, если что-то изменилось. Зовёт такт витрины и уход со страницы. */
export async function save() {
  if (!connection || saving || stopped) return;
  const { json, keys } = pack();
  if (json === lastJson) return;
  saving = true;
  try {
    const tx = connection.transaction(['state', 'blobs'], 'readwrite');
    const files = tx.objectStore('blobs');
    for (const key of keys) if (!storedKeys.has(key)) files.put(blobOf(key)!, key);
    for (const key of storedKeys) if (!keys.has(key)) files.delete(key);
    tx.objectStore('state').put({ version: VERSION, json } satisfies Saved, 'db');
    await committed(tx);
    lastJson = json;
    storedKeys = keys;
  } catch (err) {
    // Квота кончилась — дальше без сохранения: пробовать каждую секунду незачем.
    stopped = true;
    console.warn('Витрина: сохранить не вышло', err);
  } finally {
    saving = false;
  }
}

/** «Начать заново»: стереть сохранённое и открыть витрину с засева. */
export async function resetDemo() {
  stopped = true;
  try {
    const tx = connection?.transaction(['state', 'blobs'], 'readwrite');
    if (tx) {
      tx.objectStore('state').clear();
      tx.objectStore('blobs').clear();
      await committed(tx);
    }
  } finally {
    window.location.assign(import.meta.env.BASE_URL);
  }
}
