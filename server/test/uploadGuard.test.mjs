// Сторож загрузок: память, диск и дневная норма. Без сервера и настоящих файлов.
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { test } from 'node:test';
import { uploadGuard } from '../src/uploadGuard.js';

const MB = 1024 * 1024;
const plenty = () => 10_000 * MB;

function send(guard, size, { user = { id: 1 }, type = 'multipart/form-data; boundary=x' } = {}) {
  const res = Object.assign(new EventEmitter(), {
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json() { return this; },
  });
  let passed = false;
  guard({ user, headers: { 'content-type': type, ...(size == null ? {} : { 'content-length': String(size) }) } }, res, () => (passed = true));
  return { passed, status: res.statusCode, finish: (code = 201) => { res.statusCode = code; res.emit('close'); } };
}

test('обычный запрос и гость проходят мимо', () => {
  const guard = uploadGuard({ free: () => 0 });
  assert.ok(send(guard, 500 * MB, { type: 'application/json' }).passed);
  assert.ok(send(guard, 500 * MB, { user: null }).passed);
});

test('без размера — 411, больше ста мегабайт — 413', () => {
  const guard = uploadGuard({ free: plenty });
  assert.equal(send(guard, null).status, 411);
  assert.equal(send(guard, 101 * MB).status, 413);
});

test('одновременные загрузки ограничены и освобождают место', () => {
  const guard = uploadGuard({ free: plenty });
  const first = send(guard, 90 * MB);
  assert.equal(send(guard, 90 * MB, { user: { id: 2 } }).status, 503);
  first.finish();
  assert.ok(send(guard, 90 * MB, { user: { id: 2 } }).passed);
});

test('дневная норма — своя у каждого; отклонённая загрузка её не тратит', () => {
  const guard = uploadGuard({ perDay: 100 * MB, free: plenty });
  send(guard, 60 * MB).finish(400);
  send(guard, 60 * MB).finish();
  assert.equal(send(guard, 60 * MB).status, 429);
  assert.ok(send(guard, 60 * MB, { user: { id: 2 } }).passed);
});

test('диск почти полон — 507', () => {
  assert.equal(send(uploadGuard({ free: () => 160 * MB }), 20 * MB).status, 507);
});
