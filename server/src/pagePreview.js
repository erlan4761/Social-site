import { db } from './db.js';
import { publicUrl } from './media.js';
import { canSeeAuthor } from './privacy.js';
import { POST_COLUMNS, POST_VISIBLE_SQL, REPOST_VISIBLE_SQL, serialize } from './routes/posts.js';

/**
 * Превью ссылок: Телеграм, WhatsApp и поисковики не запускают скрипты, а
 * читают теги og: прямо в HTML. Поэтому страницам записи и профиля сервер
 * дописывает их сам.
 *
 * Всё — глазами гостя (viewerId = null): превью строит чужой сервер и
 * показывает его кому угодно, и закрытый профиль сюда попасть не должен.
 */
const TEXT_MAX = 200;

const escape = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function short(text) {
  const flat = text.replace(/\s+/g, ' ').trim();
  const chars = [...flat]; // по символам, а не по половинкам эмодзи
  return chars.length > TEXT_MAX ? `${chars.slice(0, TEXT_MAX - 1).join('')}…` : flat;
}

function forPost(id) {
  const row = db.prepare(`
    SELECT ${POST_COLUMNS}
    FROM posts p JOIN users u ON u.id = p.author_id
    WHERE p.id = :id AND u.banned_at IS NULL AND ${POST_VISIBLE_SQL} AND ${REPOST_VISIBLE_SQL}
  `).get({ id, viewerId: null });
  if (!row) return null;
  const outer = serialize(row);
  // Чистый репост показывает оригинал — и превью у него оригинала.
  const post = outer.shared?.kind === 'repost' && outer.shared.post ? outer.shared.post : outer;
  const photo = (post.gallery?.length ? post.gallery : [post.media]).find((m) => m?.type === 'image');
  return {
    type: 'article',
    title: `${post.author.displayName} в Duet`,
    text: short(post.body) || (photo ? 'Фотография' : 'Запись'),
    image: photo?.url ?? post.author.avatarUrl,
    large: Boolean(photo),
  };
}

function forUser(username) {
  const user = db.prepare('SELECT * FROM users WHERE username = ? AND banned_at IS NULL').get(username.toLowerCase());
  if (!user) return null;
  const open = canSeeAuthor(null, user.id);
  return {
    type: 'profile',
    title: `${user.display_name} (@${user.username})`,
    text: short(user.bio ?? '') || (open ? 'Записи в Duet' : 'Закрытый профиль в Duet'),
    image: publicUrl('avatar', user.avatar_path),
    large: false,
  };
}

/** HTML страницы с превью — или null, если показать нечего и подойдёт обычная. */
export function pageWithPreview(html, path, origin) {
  const post = /^\/p\/(\d{1,15})\/?$/.exec(path);
  const user = /^\/u\/([a-z0-9_]{1,40})\/?$/i.exec(path);
  const page = post ? forPost(Number(post[1])) : user ? forUser(user[1]) : null;
  if (!page) return null;

  const tags = [
    ['og:site_name', 'Duet'],
    ['og:type', page.type],
    ['og:title', page.title],
    ['og:description', page.text],
    ['og:url', origin + path],
    ['og:image', page.image && origin + page.image],
  ].filter(([, value]) => value)
    .map(([name, value]) => `<meta property="${name}" content="${escape(value)}" />`);
  tags.push(`<meta name="twitter:card" content="${page.large ? 'summary_large_image' : 'summary'}" />`);

  // Замена — функцией: в тексте записи бывает «$&», и строкой он бы сработал как шаблон.
  return html
    .replace(/<title>[^<]*<\/title>/, () => `<title>${escape(page.title)}</title>`)
    .replace(/<meta name="description"[^>]*>/, () => `<meta name="description" content="${escape(page.text)}" />`)
    .replace('</head>', () => `  ${tags.join('\n    ')}\n  </head>`);
}
