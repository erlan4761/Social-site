/**
 * Снимок с телефона хранит внутри место съёмки, модель и время. Файл записи
 * открыт всем, и вместе с фотографией кухни уходил бы домашний адрес. Поэтому
 * перед сохранением описание вырезается; сами пиксели и звук не трогаем —
 * перекодирования нет, качество прежнее.
 *
 * Из EXIF остаётся одно — поворот: без него вертикальные фото легли бы набок.
 * Незнакомое или повреждённое устройство файла — байты возвращаются как есть.
 */
export function stripMetadata(buffer, mime) {
  try {
    if (mime === 'image/jpeg') return stripJpeg(buffer);
    if (mime === 'image/png') return stripPng(buffer);
    if (mime === 'image/webp') return stripWebp(buffer);
    if (mime === 'video/mp4') return stripMp4(buffer);
  } catch (err) {
    if (!(err instanceof RangeError)) throw err; // вышли за край — файл обрезан
  }
  return buffer;
}

/* ─ JPEG: сегменты FF xx, длина, данные ─ */

/** Поворот (тег 0x0112) из блока Exif, 1–8; нет — null. */
function orientationOf(exif) {
  const tiff = exif.subarray(6); // после «Exif\0\0»
  if (tiff.length < 14) return null;
  const little = tiff.toString('latin1', 0, 2) === 'II';
  const u16 = (at) => (little ? tiff.readUInt16LE(at) : tiff.readUInt16BE(at));
  const u32 = (at) => (little ? tiff.readUInt32LE(at) : tiff.readUInt32BE(at));
  try {
    const ifd = u32(4);
    for (let i = 0, n = u16(ifd); i < n; i += 1) {
      const entry = ifd + 2 + i * 12;
      if (u16(entry) === 0x0112) {
        const value = u16(entry + 8);
        return value >= 1 && value <= 8 ? value : null;
      }
    }
  } catch {
    // битый Exif — значит, и поворота не узнать
  }
  return null;
}

/** Самый короткий Exif: одна запись — поворот. */
function orientationSegment(value) {
  const body = Buffer.from([
    0x45, 0x78, 0x69, 0x66, 0, 0, // Exif\0\0
    0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, // MM, 42, первый каталог — с 8-го байта
    0, 1, // одна запись
    0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, value, 0, 0, // поворот, SHORT, 1 шт.
    0, 0, 0, 0, // следующего каталога нет
  ]);
  const head = Buffer.from([0xff, 0xe1, 0, 0]);
  head.writeUInt16BE(body.length + 2, 2);
  return Buffer.concat([head, body]);
}

function stripJpeg(b) {
  const out = [b.subarray(0, 2)];
  let at = 2;
  while (at + 4 <= b.length) {
    if (b[at] !== 0xff) return b;
    const marker = b[at + 1];
    if (marker === 0xff) { at += 1; continue; } // заполнитель перед маркером
    if (marker === 0xd9) break;
    const end = at + 2 + b.readUInt16BE(at + 2);
    if (end > b.length || end < at + 4) return b;
    const segment = b.subarray(at, end);
    const data = segment.subarray(4);

    if (marker === 0xe1) {
      // Exif и XMP. Поворот — единственное, что нужно показу.
      if (data.toString('latin1', 0, 4) === 'Exif') {
        const turn = orientationOf(data);
        if (turn && turn !== 1) out.push(orientationSegment(turn));
      }
    } else if (marker === 0xe2) {
      // Цветовой профиль нужен, список вложенных снимков (MPF) — нет.
      if (data.toString('latin1', 0, 11) === 'ICC_PROFILE') out.push(segment);
    } else if (marker === 0xe0 || marker === 0xee || !(marker === 0xfe || (marker >= 0xe3 && marker <= 0xef))) {
      out.push(segment); // JFIF, Adobe и всё, из чего складывается картинка
    }
    at = end;

    if (marker === 0xda) {
      // Сжатые данные идут до следующего настоящего маркера.
      const from = at;
      while (at + 1 < b.length && !(b[at] === 0xff && b[at + 1] !== 0 && b[at + 1] !== 0xff && !(b[at + 1] >= 0xd0 && b[at + 1] <= 0xd7))) at += 1;
      if (at + 1 >= b.length) {
        out.push(b.subarray(from));
        return Buffer.concat(out);
      }
      out.push(b.subarray(from, at));
    }
  }
  // Что телефон дописал после конца снимка (видео «живого фото», второй кадр), — не наше.
  out.push(Buffer.from([0xff, 0xd9]));
  return Buffer.concat(out);
}

/* ─ PNG: блоки «длина, имя, данные, CRC» ─ */
const PNG_DROP = new Set(['eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME']);

function stripPng(b) {
  const out = [b.subarray(0, 8)];
  let at = 8;
  while (at + 12 <= b.length) {
    const end = at + 12 + b.readUInt32BE(at);
    if (end > b.length) return b;
    const type = b.toString('latin1', at + 4, at + 8);
    if (!PNG_DROP.has(type)) out.push(b.subarray(at, end));
    at = end;
    if (type === 'IEND') return Buffer.concat(out);
  }
  return b;
}

/* ─ WebP: контейнер RIFF, блоки выровнены по чётному байту ─ */
function stripWebp(b) {
  const out = [];
  let at = 12;
  while (at + 8 <= b.length) {
    const size = b.readUInt32LE(at + 4);
    const end = at + 8 + size + (size % 2);
    if (at + 8 + size > b.length) return b;
    const type = b.toString('latin1', at, at + 4);
    if (type === 'VP8X') {
      const head = Buffer.from(b.subarray(at, end));
      head[8] &= ~0x0c; // флаги «есть Exif» и «есть XMP»
      out.push(head);
    } else if (type !== 'EXIF' && type !== 'XMP ') {
      out.push(b.subarray(at, end));
    }
    at = end;
  }
  const body = Buffer.concat(out);
  const head = Buffer.from(b.subarray(0, 12));
  head.writeUInt32LE(body.length + 4, 4);
  return Buffer.concat([head, body]);
}

/* ─ MP4: коробки в коробках ─
   Место съёмки лежит в moov/udta и moov/meta. Вырезать нельзя: сдвинулись бы
   адреса кадров. Коробка переименовывается в «free» (пустое место), а её
   содержимое забивается нулями — длина файла прежняя. */
const MP4_PARENTS = new Set(['moov', 'trak']);
const MP4_DROP = new Set(['udta', 'meta', 'uuid']);

function stripMp4(b) {
  const out = Buffer.from(b);
  const walk = (from, to, inside) => {
    let at = from;
    while (at + 8 <= to) {
      let size = out.readUInt32BE(at);
      let head = 8;
      if (size === 1) {
        size = Number(out.readBigUInt64BE(at + 8));
        head = 16;
      } else if (size === 0) size = to - at;
      if (size < head || at + size > to) return;
      const type = out.toString('latin1', at + 4, at + 8);
      if (MP4_PARENTS.has(type)) walk(at + head, at + size, true);
      else if (type === 'uuid' || (inside && MP4_DROP.has(type))) {
        out.write('free', at + 4, 'latin1');
        out.fill(0, at + head, at + size);
      }
      at += size;
    }
  };
  walk(0, out.length, false);
  return out;
}
