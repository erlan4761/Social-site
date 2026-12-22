import { statfsSync } from 'node:fs';
import { dataDir } from './dataDir.js';

const MB = 1024 * 1024;
const DAY_MS = 24 * 60 * 60_000;

/** Больше за один запрос не принимаем: файлы до проверки формата лежат в памяти. */
export const REQUEST_MAX = 100 * MB;
/** И столько — на всех сразу: у недорогого сервера памяти 512 МБ на всё. */
const IN_FLIGHT_MAX = 160 * MB;
/** Свободное место, которое не отдаём файлам: базе и её копиям тоже надо куда-то писать. */
const DISK_RESERVE = 150 * MB;

function freeOnDisk() {
  const { bavail, bsize } = statfsSync(dataDir);
  return bavail * bsize;
}

/**
 * Сторож загрузок: решает по размеру запроса, до того как тело прочитано.
 * Без него десяток больших видео разом исчерпал бы память и уронил сервер, а
 * один усердный человек заполнил бы диск — и база перестала бы записывать
 * даже сообщения. Гостя пропускает: ему откажет сам маршрут.
 */
export function uploadGuard({ perDay = 500 * MB, free = freeOnDisk } = {}) {
  const used = new Map();
  let inFlight = 0;

  setInterval(() => {
    const now = Date.now();
    for (const [id, entry] of used) if (entry.resetAt <= now) used.delete(id);
  }, 60 * 60_000).unref();

  return (req, res, next) => {
    if (!req.user || !/^multipart\/form-data/i.test(req.headers['content-type'] ?? '')) return next();
    const refuse = (status, error) => res.status(status).json({ error });

    const size = Number(req.headers['content-length']);
    if (!Number.isSafeInteger(size) || size <= 0) return refuse(411, 'Не указан размер загрузки');
    if (size > REQUEST_MAX) return refuse(413, `Слишком много за раз: вместе файлы не больше ${REQUEST_MAX / MB} МБ`);

    const now = Date.now();
    let entry = used.get(req.user.id);
    if (!entry || entry.resetAt <= now) entry = { bytes: 0, resetAt: now + DAY_MS };
    if (entry.bytes + size > perDay) return refuse(429, 'На сегодня хватит файлов: дневной предел загрузок исчерпан. Продолжите завтра.');
    if (free() - size < DISK_RESERVE) {
      console.error(`Место на диске заканчивается: свободно ${Math.round(free() / MB)} МБ, загрузки остановлены.`);
      return refuse(507, 'Загрузка файлов временно недоступна. Текст отправить можно.');
    }
    if (inFlight + size > IN_FLIGHT_MAX) return refuse(503, 'Сейчас загружают слишком много файлов. Попробуйте через минуту.');

    entry.bytes += size;
    used.set(req.user.id, entry);
    inFlight += size;
    res.on('close', () => {
      inFlight -= size;
      // Не приняли (не тот формат, ошибка) — место не занято, и день не тратим.
      if (res.statusCode >= 400) entry.bytes -= size;
    });
    next();
  };
}
