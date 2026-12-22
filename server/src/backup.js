import { mkdirSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { dataDir } from './dataDir.js';
import { db } from './db.js';

/**
 * Резервные копии базы — раз в сутки, рядом с ней, последние семь.
 *
 * Спасают от испорченной базы и ошибочного удаления, но лежат на том же диске:
 * от потери самого диска защищает только копия в другом месте (README).
 * Копирует сам SQLite (VACUUM INTO): файл цельный, даже если в эту минуту
 * пишут, и сразу открывается. Просто скопировать app.db нельзя — свежие
 * записи живут отдельно, в журнале WAL.
 */
export const backupsDir = join(dataDir, 'backups');
const DAY_MS = 24 * 60 * 60_000;
const NAME = /^app-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}\.db$/;

const keep = () => {
  const n = Number(process.env.BACKUP_KEEP ?? 7);
  return Number.isInteger(n) && n >= 0 ? n : 7;
};

/** Готовые копии, свежие сверху. */
export function listBackups() {
  try {
    return readdirSync(backupsDir).filter((f) => NAME.test(f)).sort().reverse();
  } catch {
    return [];
  }
}

/** Снять копию сейчас. Возвращает путь к файлу. */
export function backupNow(now = new Date()) {
  mkdirSync(backupsDir, { recursive: true });
  const file = join(backupsDir, `app-${now.toISOString().slice(0, 19).replaceAll(':', '-')}.db`);
  // Сначала под временным именем: оборвись копирование — половина файла не
  // сойдёт за готовую копию и не вытеснит настоящую.
  const partial = join(backupsDir, 'partial.tmp');
  rmSync(partial, { force: true });
  db.prepare('VACUUM INTO ?').run(partial);
  renameSync(partial, file);
  for (const old of listBackups().slice(Math.max(1, keep()))) rmSync(join(backupsDir, old), { force: true });
  return file;
}

/** Копия, если последней больше суток. Зовёт такт планировщика; BACKUP_KEEP=0 — выключено. */
let failedAt = 0;
export function backupIfDue(now = Date.now()) {
  if (keep() === 0) return null;
  // Не вышло (кончилось место) — следующая попытка через час, а не через такт.
  if (now - failedAt < 60 * 60_000) return null;
  const [latest] = listBackups();
  if (latest && now - statSync(join(backupsDir, latest)).mtimeMs < DAY_MS) return null;
  try {
    return backupNow(new Date(now));
  } catch (err) {
    failedAt = now;
    throw err;
  }
}
