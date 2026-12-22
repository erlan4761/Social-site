// Превью ссылок, резервная копия и заголовки — на своей временной базе, без сервера.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';

const dir = mkdtempSync(join(tmpdir(), 'duet-test-'));
process.env.DATA_DIR = dir;
process.env.DB_PATH = join(dir, 'app.db');
process.env.BACKUP_KEEP = '2';
const { db, nowIso } = await import('../src/db.js');
const { pageWithPreview } = await import('../src/pagePreview.js');
const { backupIfDue, backupNow, listBackups } = await import('../src/backup.js');
const { securityHeaders } = await import('../src/security.js');
after(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

const HTML = '<html><head><title>Duet</title><meta name="description" content="общее" /></head><body></body></html>';
const page = (path) => pageWithPreview(HTML, path, 'https://duet.test');
const person = (name, extra = '') => {
  const id = Number(db.prepare('INSERT INTO users (username, display_name, bio, password_hash, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(name, `Имя ${name}`, 'Снимаю <горы> & "море"', 'x', nowIso()).lastInsertRowid);
  if (extra) db.prepare(`UPDATE users SET ${extra} WHERE id = ?`).run(id);
  return id;
};
const write = (author, body) => Number(db.prepare('INSERT INTO posts (author_id, body, created_at) VALUES (?, ?, ?)').run(author, body, nowIso()).lastInsertRowid);

const open = person('open');
const closed = person('closed', 'private = 1');
const banned = person('banned', "banned_at = '2026-01-01'");

test('запись: имя и текст в тегах, разметка обезврежена, «$&» — просто текст', () => {
  const html = page(`/p/${write(open, '"><script>alert(1)</script> цена $& рублей')}`);
  assert.match(html, /<title>Имя open в Duet<\/title>/);
  assert.match(html, /og:description" content="&quot;&gt;&lt;script&gt;alert\(1\)&lt;\/script&gt; цена \$&amp; рублей"/);
  assert.ok(!html.includes('<script>alert'));
  assert.ok(!html.includes('content="общее"'));
});

test('закрытое, заблокированное и несуществующее в превью не попадает', () => {
  assert.equal(page(`/p/${write(closed, 'тайна')}`), null);
  assert.equal(page(`/p/${write(banned, 'спам')}`), null);
  assert.equal(page('/u/banned'), null);
  assert.equal(page('/p/99999'), null);
  assert.equal(page('/settings'), null);
});

test('профиль: имя, логин, «о себе»', () => {
  const html = page('/u/Open');
  assert.match(html, /og:title" content="Имя open \(@open\)"/);
  assert.match(html, /Снимаю &lt;горы&gt; &amp; &quot;море&quot;/);
});

test('резервная копия открывается и содержит данные; лишние старые уходят', () => {
  const file = backupNow(new Date('2026-01-01T00:00:00Z'));
  const copy = new DatabaseSync(file, { readOnly: true });
  assert.equal(copy.prepare('SELECT COUNT(*) AS n FROM users').get().n, 3);
  copy.close();
  backupNow(new Date('2026-01-02T00:00:00Z'));
  backupNow(new Date('2026-01-03T00:00:00Z'));
  assert.deepEqual(listBackups(), ['app-2026-01-03T00-00-00.db', 'app-2026-01-02T00-00-00.db']);
  assert.equal(backupIfDue(), null, 'свежая есть — новая не нужна');
  assert.ok(backupIfDue(Date.now() + 25 * 60 * 60_000), 'прошли сутки — пора');
});

test('CSP разрешает встроенный скрипт страницы только по отпечатку', () => {
  const headers = {};
  securityHeaders('<script>a()</script><script type="module" src="/x.js"></script>')({}, { setHeader: (k, v) => (headers[k] = v) }, () => undefined);
  const script = headers['Content-Security-Policy'].split('; ').find((x) => x.startsWith('script-src'));
  assert.match(script, /^script-src 'self' 'sha256-[A-Za-z0-9+/=]+'$/);
});
