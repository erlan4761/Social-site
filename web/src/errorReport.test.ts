import { afterEach, expect, it, vi } from 'vitest';
import { sendReport } from './errorReport';

const sent = vi.fn((_url: string, _init: RequestInit) => Promise.resolve(new Response(null, { status: 204 })));
vi.stubGlobal('fetch', sent);
afterEach(() => sent.mockClear());

it('сообщает о поломке один раз, без логина в адресе', () => {
  window.history.replaceState(null, '', '/u/anna?token=secret');
  sendReport(new TypeError('x is undefined'));
  sendReport(new TypeError('x is undefined'));
  expect(sent).toHaveBeenCalledTimes(1);
  const body = JSON.parse(String(sent.mock.calls[0][1].body));
  expect(body).toMatchObject({ message: 'TypeError: x is undefined', path: '/u/…' });
  expect(JSON.stringify(body)).not.toContain('secret');
});

it('молчит о связи, отказах сервера и расширениях', () => {
  sendReport(new TypeError('Failed to fetch'));
  sendReport(Object.assign(new Error('Не найдено'), { name: 'ApiError' }));
  sendReport(Object.assign(new Error('чужое'), { stack: 'at chrome-extension://abc/x.js:1:1' }));
  sendReport(undefined);
  expect(sent).not.toHaveBeenCalled();
});

it('не больше пяти за посещение', () => {
  for (let i = 0; i < 10; i += 1) sendReport(new Error(`сбой ${i}`));
  expect(sent).toHaveBeenCalledTimes(4); // одна уже ушла в первом тесте
});
