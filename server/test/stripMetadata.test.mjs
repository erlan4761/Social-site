// Место съёмки, модель и время не должны доехать до диска; картинка — должна.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { stripMetadata } from '../src/stripMetadata.js';

const SECRET = 'GPS 42.8746 N 74.5698 E';
const has = (buf, text) => buf.includes(Buffer.from(text, 'latin1'));

const segment = (marker, data) => {
  const head = Buffer.from([0xff, marker, 0, 0]);
  head.writeUInt16BE(data.length + 2, 2);
  return Buffer.concat([head, data]);
};
/** Exif с одной записью — поворотом — и секретом следом. */
const exif = (turn) => Buffer.concat([
  Buffer.from('Exif\0\0II*\0\x08\0\0\0', 'latin1'),
  Buffer.from([1, 0, 0x12, 0x01, 3, 0, 1, 0, 0, 0, turn, 0, 0, 0, 0, 0, 0, 0]),
  Buffer.from(SECRET),
]);
const SCAN = Buffer.concat([segment(0xda, Buffer.from([1, 1, 0, 0, 63, 0])), Buffer.from([1, 2, 0xff, 0, 3, 0xff, 0xd0, 4])]);
const jpeg = (...parts) => Buffer.concat([Buffer.from([0xff, 0xd8]), ...parts, SCAN, Buffer.from([0xff, 0xd9])]);
const icc = segment(0xe2, Buffer.from('ICC_PROFILE\0цвет'));
const table = segment(0xdb, Buffer.alloc(65, 1));

test('JPEG: место съёмки, XMP и комментарий уходят, цвет и картинка остаются', () => {
  const out = stripMetadata(jpeg(segment(0xe1, exif(1)), segment(0xe1, Buffer.from(`http://ns.adobe.com/xap/1.0/\0${SECRET}`)), segment(0xfe, Buffer.from(SECRET)), icc, table), 'image/jpeg');
  assert.deepEqual(out, jpeg(icc, table));
});

test('JPEG: поворот сохраняется, а место — нет', () => {
  const out = stripMetadata(jpeg(segment(0xe1, exif(6)), table), 'image/jpeg');
  assert.ok(!has(out, SECRET));
  assert.ok(out.includes(Buffer.from([0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6])));
});

test('JPEG: дописанное после конца снимка (видео «живого фото») отрезается', () => {
  const plain = jpeg(table);
  assert.deepEqual(stripMetadata(Buffer.concat([plain, Buffer.from(SECRET)]), 'image/jpeg'), plain);
});

test('PNG: текст и Exif уходят, остальное байт в байт', () => {
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    return Buffer.concat([len, Buffer.from(type), data, Buffer.alloc(4, 9)]);
  };
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const [a, z] = [chunk('IHDR', Buffer.alloc(13, 1)), chunk('IEND', Buffer.alloc(0))];
  const out = stripMetadata(Buffer.concat([sig, a, chunk('eXIf', Buffer.from(SECRET)), chunk('tEXt', Buffer.from(SECRET)), z]), 'image/png');
  assert.deepEqual(out, Buffer.concat([sig, a, z]));
});

test('WebP: блоки EXIF и XMP уходят, размер и флаги сходятся', () => {
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32LE(data.length);
    return Buffer.concat([Buffer.from(type), len, data, Buffer.alloc(data.length % 2)]);
  };
  const webp = (...parts) => {
    const body = Buffer.concat(parts);
    const len = Buffer.alloc(4);
    len.writeUInt32LE(body.length + 4);
    return Buffer.concat([Buffer.from('RIFF'), len, Buffer.from('WEBP'), body]);
  };
  const flags = (n) => chunk('VP8X', Buffer.from([n, 0, 0, 0, 1, 0, 0, 1, 0, 0]));
  const pixels = chunk('VP8 ', Buffer.from([1, 2, 3]));
  const out = stripMetadata(webp(flags(0x1c), pixels, chunk('EXIF', Buffer.from(SECRET)), chunk('XMP ', Buffer.from(SECRET))), 'image/webp');
  assert.deepEqual(out, webp(flags(0x10), pixels));
});

test('MP4: место съёмки забито нулями, длина и кадры прежние', () => {
  const box = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length + 8);
    return Buffer.concat([len, Buffer.from(type, 'latin1'), data]);
  };
  const secret = Buffer.from(SECRET);
  const file = Buffer.concat([
    box('ftyp', Buffer.from('isom')),
    box('moov', Buffer.concat([box('mvhd', Buffer.alloc(8, 1)), box('trak', box('udta', secret)), box('udta', box('\xa9xyz', secret)), box('meta', secret)])),
    box('mdat', Buffer.from('кадры')),
  ]);
  const out = stripMetadata(file, 'video/mp4');
  assert.equal(out.length, file.length);
  assert.ok(!has(out, SECRET));
  assert.ok(out.includes(Buffer.from('кадры')));
  assert.ok(has(file, SECRET), 'исходный буфер не тронут');
});

test('повреждённое и чужое — как есть', () => {
  const broken = Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0xff, 0xff, 1, 2]);
  assert.deepEqual(stripMetadata(broken, 'image/jpeg'), broken);
  const gif = Buffer.from('GIF89a..........');
  assert.equal(stripMetadata(gif, 'image/gif'), gif);
});
