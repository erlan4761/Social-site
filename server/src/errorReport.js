import { statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { dataDir } from './dataDir.js';
import { sendMail } from './email.js';

/**
 * Оповещение о сбоях: сбой пишется в лог и, если задан ALERT_EMAIL, уходит письмом.
 *
 * Писем мало намеренно: лимит Resend общий с кодами входа, и лавина ошибок не
 * должна оставить людей без входа. Одинаковые сбои складываются в одну строку со
 * счётчиком, между письмами — пауза, в сутки — потолок. Личного в письме нет:
 * ни кто, ни полного адреса — только начало пути и место в коде.
 */
const DAY_MS = 24 * 60 * 60_000;
const MAX_KINDS = 20;

/** `/api/messages/anna?x=1` → `/api/messages/…`: дальше бывают логины и коды приглашений. */
export function shortPath(path) {
  const parts = String(path ?? '').split(/[?#]/)[0].split('/').filter(Boolean);
  const keep = parts[0] === 'api' ? 2 : 1;
  return `/${parts.slice(0, keep).join('/')}${parts.length > keep ? '/…' : ''}`.slice(0, 60);
}

const cut = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '');

/** Одинаковые сбои отличаются только числами — по ним и не различаем. */
const kindOf = (e) => `${e.message}\n${e.stack.split('\n').find((l) => /^\s*at |@/.test(l)) ?? ''}`.replace(/\d+/g, '#');

export function createReporter({ subject, send, delayMs = 5000, pauseMs = 15 * 60_000, perDay = 10, now = Date.now }) {
  let pending = new Map();
  let timer = null;
  let sent = [];

  async function flush() {
    clearTimeout(timer);
    timer = null;
    if (pending.size === 0) return;
    const batch = [...pending.values()];
    pending = new Map();
    sent = [...sent.filter((at) => now() - at < DAY_MS), now()];
    const text = batch
      .map((e) => `${e.count > 1 ? `[${e.count} раз] ` : ''}${e.where}\n${e.stack.includes(e.message) ? '' : `${e.message}\n`}${e.stack}`)
      .join('\n\n────────\n\n');
    await send({ subject: `${subject}: ${batch[0].message.slice(0, 80).replace(/\s+/g, ' ')}`, text });
  }

  function schedule() {
    if (timer) return;
    const fresh = sent.filter((at) => now() - at < DAY_MS);
    const last = fresh.at(-1);
    let wait = delayMs;
    if (last != null) wait = Math.max(wait, last + pauseMs - now());
    if (fresh.length >= perDay) wait = Math.max(wait, fresh.at(-perDay) + DAY_MS - now());
    timer = setTimeout(() => void flush(), wait);
    timer.unref?.();
  }

  function add(where, { message, stack }) {
    const entry = { where, message: cut(message, 300) || 'Без описания', stack: cut(stack, 2000), count: 1 };
    const kind = kindOf(entry);
    const known = pending.get(kind);
    if (known) known.count += 1;
    else if (pending.size < MAX_KINDS) pending.set(kind, entry);
    schedule();
  }

  return { add, flush };
}

const to = process.env.ALERT_EMAIL;
const mail = (letter) => sendMail({ to, ...letter });
const server = to ? createReporter({ subject: 'Duet, сбой на сервере', send: mail }) : null;
// Об ошибках интерфейса сообщает браузер, а прислать туда может кто угодно, — писем меньше.
const browser = to ? createReporter({ subject: 'Duet, ошибка у людей на экране', send: mail, pauseMs: 60 * 60_000, perDay: 4 }) : null;

const plain = (err) => (err instanceof Error ? { message: err.message, stack: err.stack ?? '' } : { message: String(err), stack: '' });

/** Сбой на сервере: `where` — что делали («POST /api/posts», «резервная копия»). */
export function reportError(where, err) {
  console.error(`${where}:`, err);
  server?.add(where, plain(err));
}

/** POST /api/client-errors: у человека сломался экран. Кто он — не записываем. */
export function clientErrors(req, res) {
  const { message, stack, path } = req.body ?? {};
  if (typeof message !== 'string' || !message.trim()) return res.status(400).json({ error: 'Нет описания ошибки' });
  // Управляющие символы — вон: чужой текст не должен подделывать строки лога.
  // eslint-disable-next-line no-control-regex
  const clean = (value, max) => cut(value, max).replace(/[\u0000-\u0009\u000b-\u001f\u007f\u2028\u2029]/g, ' ');
  const report = { message: clean(message, 300).replaceAll('\n', ' '), stack: clean(stack, 2000) };
  const where = `экран ${clean(shortPath(path), 60).replaceAll('\n', ' ')}`;
  console.warn(`Ошибка интерфейса, ${where}: ${report.message}`);
  browser?.add(where, report);
  res.status(204).end();
}

const CRASH_MAIL = join(dataDir, 'crash-mail');

/** Падение процесса: письмо — сразу, но если сервер падает по кругу, не чаще раза в час. */
async function crashed(err) {
  console.error('Сервер упал:', err);
  if (!server) return;
  try {
    if (Date.now() - statSync(CRASH_MAIL).mtimeMs < 60 * 60_000) return;
  } catch {
    /* ещё не падал */
  }
  try {
    writeFileSync(CRASH_MAIL, new Date().toISOString());
  } catch {
    /* диск полон — письмо важнее отметки */
  }
  server.add('Сервер упал и перезапускается', plain(err));
  await server.flush();
}

/** Забытое отклонённое обещание — сбой одного запроса; исключение вне запроса — выходим, хостинг поднимет заново. */
export function watchProcess() {
  process.on('unhandledRejection', (err) => reportError('Необработанное обещание', err));
  process.on('uncaughtException', (err) => {
    setTimeout(() => process.exit(1), 5000);
    void crashed(err).finally(() => process.exit(1));
  });
}
