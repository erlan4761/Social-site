import { afterEach, expect, it, vi } from 'vitest';
import { shrinkPhoto } from './shrinkPhoto';

const file = (type: string, size: number, name = 'IMG_1.jpeg') => new File([new Uint8Array(size)], name, { type });
/** Кадр заданного размера; холст «сжимает» до ста байт. */
function browser(width: number, height: number, out = 100) {
  vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue({ width, height, close: () => undefined }));
  const size = { w: 0, h: 0 };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    drawImage: (_: unknown, _x: number, _y: number, w: number, h: number) => Object.assign(size, { w, h }),
  } as unknown as null);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done, type) => done(new Blob([new Uint8Array(out)], { type })));
  return size;
}
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('большое фото — до 2560 по длинной стороне', async () => {
  const size = browser(4000, 3000);
  const out = (await shrinkPhoto(file('image/jpeg', 2_000_000))) as File;
  expect(size).toEqual({ w: 2560, h: 1920 });
  expect([out.name, out.type, out.size]).toEqual(['IMG_1.jpg', 'image/jpeg', 100]);
});

it('PNG становится WebP: прозрачность остаётся', async () => {
  browser(4000, 3000);
  expect(((await shrinkPhoto(file('image/png', 2_000_000, 'a.png'))) as File).name).toBe('a.webp');
});

it('лёгкое, GIF, видео и «не стало легче» — исходный файл', async () => {
  browser(1000, 800, 5_000_000);
  for (const f of [file('image/jpeg', 1000), file('image/gif', 2_000_000), file('video/mp4', 2_000_000), file('image/jpeg', 2_000_000)]) {
    expect(await shrinkPhoto(f)).toBe(f);
  }
});

it('снимок не прочитался — отправляем как есть', async () => {
  vi.stubGlobal('createImageBitmap', vi.fn().mockRejectedValue(new Error('битый')));
  const f = file('image/jpeg', 2_000_000);
  expect(await shrinkPhoto(f)).toBe(f);
});
