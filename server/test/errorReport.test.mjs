// Оповещение о сбоях: письма складываются, их немного, личного в них нет.
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mock, test } from 'node:test';

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), 'duet-err-'));
const { clientErrors, createReporter, shortPath } = await import('../src/errorReport.js');

const MIN = 60_000;
const boom = (message) => ({ message, stack: `Error: ${message}\n    at save (posts.js:10:5)` });

test('путь — без логинов, кодов и параметров', () => {
  assert.equal(shortPath('/api/messages/anna/12?token=abc'), '/api/messages/…');
  assert.equal(shortPath('/join/SECRET'), '/join/…');
  assert.equal(shortPath('/reset?token=abc'), '/reset');
  assert.equal(shortPath('/'), '/');
  assert.equal(shortPath(undefined), '/');
});

test('одинаковые сбои — одно письмо со счётчиком; следующее — после паузы', async () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const letters = [];
  const r = createReporter({ subject: 'Duet', send: async (l) => letters.push(l) });
  for (const id of [1, 2, 3]) r.add('POST /api/posts', boom(`запись ${id} не найдена`));
  assert.equal(letters.length, 0);
  mock.timers.tick(5000);
  assert.equal(letters.length, 1);
  assert.match(letters[0].text, /^\[3 раз\] POST \/api\/posts/);
  assert.match(letters[0].subject, /^Duet: запись 1 не найдена/);

  r.add('GET /api/tags', boom('другое'));
  mock.timers.tick(14 * MIN);
  assert.equal(letters.length, 1);
  mock.timers.tick(2 * MIN);
  assert.equal(letters.length, 2);
  mock.timers.reset();
});

test('в сутки — не больше потолка', () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  let letters = 0;
  const r = createReporter({ subject: 'Duet', send: async () => { letters += 1; }, perDay: 3 });
  for (let i = 0; i < 23 * 4; i += 1) {
    r.add('такт', boom('диск полон'));
    mock.timers.tick(15 * MIN);
  }
  assert.equal(letters, 3);
  mock.timers.tick(2 * 60 * MIN);
  assert.equal(letters, 4);
  mock.timers.reset();
});

test('ошибка из браузера: пустое отклоняется, строки лога не подделать', () => {
  const warn = mock.method(console, 'warn', () => undefined);
  const reply = () => {
    const res = { code: 200, status(c) { res.code = c; return res; }, json: () => res, end: () => res };
    return res;
  };
  const bad = reply();
  clientErrors({ body: { message: 42 } }, bad);
  assert.equal(bad.code, 400);
  const ok = reply();
  clientErrors({ body: { message: 'x is undefined\nСервер упал', stack: null, path: '/u/anna' } }, ok);
  assert.equal(ok.code, 204);
  assert.equal(warn.mock.calls[0].arguments[0], 'Ошибка интерфейса, экран /u/…: x is undefined Сервер упал');
  warn.mock.restore();
});
