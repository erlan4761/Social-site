import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mockApi as api } from './mockApi';
import { pack, unpack } from './persist';
import { blobOf } from './blobs';
import { seed } from './seed';
import { db } from './store';

/** Сохранение витрины: IndexedDB в jsdom нет, проверяется упаковка — в ней вся логика. */
describe('витрина: память между загрузками', () => {
  beforeEach(() => {
    let n = 0;
    vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:test/${++n}`);
    seed();
  });

  it('запись, вход и файлы переживают перезагрузку; адрес файла — новый', async () => {
    const file = new File(['x'], 'foto.png', { type: 'image/png' });
    const { post } = await api.createPost('Сохранится?', [file]);
    const { json, keys } = pack();
    expect(json).not.toContain('blob:test/');

    const files = new Map([...keys].map((k) => [k, blobOf(k)!]));
    expect([...files.values()]).toContain(file);
    seed();
    expect(db.posts.some((p) => p.id === post.id && p.body === 'Сохранится?')).toBe(false);

    unpack(json, files);
    const back = (await api.post(post.id)).post;
    expect(back.body).toBe('Сохранится?');
    expect(back.media?.url).toMatch(/^blob:test\//);
    expect(back.media?.url).not.toBe(post.media?.url);
    expect((await api.me()).user?.username).toBe('demo');
  });

  it('файл в хранилище не нашёлся — пустой адрес, остальное на месте', async () => {
    const { post } = await api.createPost('Без файла', [new File(['x'], 'a.png', { type: 'image/png' })]);
    const { json } = pack();
    unpack(json, new Map());
    expect((await api.post(post.id)).post.media?.url).toBe('');
  });
});

describe('витрина: засев', () => {
  it('в ленте свежие сверху: порядок по id совпадает с порядком по времени', async () => {
    seed();
    const times = (await api.posts()).posts.map((p) => Date.parse(p.createdAt));
    expect(times).toEqual([...times].sort((a, b) => b - a));
  });
});
