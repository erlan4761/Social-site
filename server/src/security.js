import { createHash } from 'node:crypto';

/**
 * Защитные заголовки. Главный — CSP: даже если в текст записи однажды просочится
 * разметка, браузер не выполнит чужой скрипт и не отправит данные на чужой адрес.
 *
 * Встроенный скрипт в index.html один (тема до первой отрисовки), и разрешён он
 * отпечатком, а не «unsafe-inline»: отпечаток считается из самой страницы, так что
 * правка скрипта ничего не ломает.
 */
export function securityHeaders(indexHtml = '') {
  const hashes = [...indexHtml.matchAll(/<script>([\s\S]*?)<\/script>/g)]
    .map(([, code]) => `'sha256-${createHash('sha256').update(code).digest('base64')}'`);
  const csp = [
    "default-src 'self'",
    `script-src ${["'self'", ...hashes].join(' ')}`,
    // Стили в атрибутах ставит сам React: цвета монограмм, места меню.
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    "img-src 'self' data: blob:",
    "media-src 'self' data: blob:",
    "connect-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    // Чужая страница не покажет Duet в рамке и не выманит клик.
    "frame-ancestors 'none'",
  ].join('; ');
  const production = process.env.NODE_ENV === 'production';

  return (_req, res, next) => {
    // Браузер, который «угадывает» тип файла по байтам, запустил бы .html,
    // переименованный в картинку, как страницу. Запрещаем для всех ответов.
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', csp);
    // Наружу — только адрес сайта: в пути бывают коды приглашений и сброса пароля.
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    // Камера и микрофон — свои звонки и голосовые; остальное сайту не нужно.
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=(), payment=(), usb=()');
    if (production) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
    next();
  };
}
