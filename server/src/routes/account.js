import { Router } from 'express';
import { acceptRequest } from './users.js';
import { db, nowIso } from '../db.js';
import {
  SESSION_COOKIE, SESSION_TTL_OPTIONS, applySessionTtl, hashPassword, publicUser, requireAuth, setSessionCookie, ttlDaysOf, verifyPassword,
} from '../auth.js';
import { dropAttachment } from '../messageExtras.js';
import { deleteUpload } from '../media.js';
import { datingFiles } from '../dating.js';
import { dropPrefs } from '../prefs.js';
import { dropDrafts } from '../drafts.js';
import { heirOf } from '../chatRoles.js';
import { exportFor } from '../exportData.js';
import { HOLD_DAYS, changeUsername, holdUsername, usernameTaken } from '../usernames.js';
import { unpin } from '../pins.js';
import { LAST_SEEN_OPTIONS } from '../presence.js';
import { checkCode, contactOf, hasPassword, isEmail, normalizePhone, sendCode } from '../phone.js';
import { PHONE_PRIVACY_OPTIONS } from '../phoneBook.js';
import {
  backupCodesLeft, issueBackupCodes, matchTotp, newSecret, otpauthUri, twoFactorOn, useSecondFactor,
} from '../twoFactor.js';
import * as v from '../validate.js';

/**
 * Настройки аккаунта: почта и номер, кому видно время визита, пароль, сеансы
 * и удаление. Всё — только о себе, поэтому чужого id в путях нет вовсе.
 *
 * Два вида аккаунтов (см. users.password_login): старые входят по логину и
 * паролю и могут привязать номер; созданные по коду входят только кодом на
 * свою почту или номер, а пароль у них — необязательная двухэтапная проверка.
 */
export const router = Router();
router.use(requireAuth);

const WRONG_PASSWORD = 'Пароль не подходит';
const NO_PROOF = 'Нет ни пароля, ни номера, ни почты — удаление подтвердить нечем';

const me = (req) => db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);

router.get('/', (req, res) => {
  const row = me(req);
  res.json({
    email: row.email ?? null,
    phone: row.phone ?? null,
    hasPassword: hasPassword(row),
    passwordLogin: Boolean(row.password_login),
    lastSeen: row.last_seen_privacy,
    phoneFind: row.phone_find,
    phoneShow: row.phone_show,
    createdAt: row.created_at,
    twoFactor: twoFactorOn(row) ? { enabled: true, backupCodesLeft: backupCodesLeft(row.id) } : { enabled: false },
    sessionTtlDays: ttlDaysOf(row),
    privateProfile: Boolean(row.private),
  });
});

/**
 * Закрытый профиль. Закрыть — нынешние подписчики остаются, новые придут
 * заявками. Открыть — все ждущие заявки принимаются: держать их незачем,
 * записи теперь видны всем.
 */
router.put('/private', (req, res) => {
  if (typeof req.body?.private !== 'boolean') return res.status(400).json({ error: 'Нужно true или false' });
  db.prepare('UPDATE users SET private = ? WHERE id = ?').run(req.body.private ? 1 : 0, req.user.id);
  let accepted = 0;
  if (!req.body.private) {
    const pending = db.prepare('SELECT requester_id FROM follow_requests WHERE target_id = ? ORDER BY created_at').all(req.user.id);
    for (const r of pending) acceptRequest(r.requester_id, req.user.id);
    accepted = pending.length;
  }
  res.json({ privateProfile: req.body.private, accepted });
});

/**
 * Через сколько дней без использования сеанс закрывается сам. Новый срок
 * касается и открытых сеансов — от их последнего использования: те, что уже
 * дольше неактивны, закрываются сразу. Текущий в ходу — он остаётся.
 */
router.put('/session-ttl', (req, res) => {
  const days = Number(req.body?.days);
  if (!SESSION_TTL_OPTIONS.includes(days)) {
    return res.status(400).json({ error: `Срок — один из: ${SESSION_TTL_OPTIONS.join(', ')} дней` });
  }
  db.prepare('UPDATE users SET session_ttl_days = ? WHERE id = ?').run(days, req.user.id);
  // Текущим пользуются прямо сейчас — отмечаем, чтобы новый срок считался от «сейчас».
  db.prepare('UPDATE sessions SET last_used_at = ? WHERE token = ?').run(nowIso(), req.sessionToken);
  const ended = applySessionTtl(req.user.id, days);
  const current = db.prepare('SELECT expires_at FROM sessions WHERE token = ?').get(req.sessionToken);
  if (current) setSessionCookie(res, { token: req.sessionToken, expires: new Date(current.expires_at) });
  res.json({ days, ended });
});

/* ─ Номер телефона ─────────────────────────────────────────────────────
 * Привязать или сменить: код приходит на новый номер — так подтверждается,
 * что он ваш. Номер, уже привязанный к другому аккаунту, не отдаётся.
 */

router.post('/phone/start', async (req, res, next) => {
  try {
    const phone = normalizePhone(req.body?.phone);
    const owner = db.prepare('SELECT id FROM users WHERE phone = ?').get(phone);
    if (owner?.id === req.user.id) return res.status(400).json({ error: 'Это уже ваш номер' });
    if (owner) return res.status(409).json({ error: 'Этот номер привязан к другому аккаунту' });
    res.json({ ok: true, phone, ...(await sendCode({ phone, purpose: 'link', userId: req.user.id })) });
  } catch (err) {
    next(err);
  }
});

router.put('/phone', (req, res, next) => {
  try {
    const phone = normalizePhone(req.body?.phone);
    checkCode({ phone, purpose: 'link', code: req.body?.code, userId: req.user.id });
    // Пока шёл код, номер мог уйти другому.
    if (db.prepare('SELECT 1 FROM users WHERE phone = ? AND id <> ?').get(phone, req.user.id)) {
      return res.status(409).json({ error: 'Этот номер привязан к другому аккаунту' });
    }
    db.prepare('UPDATE users SET phone = ? WHERE id = ?').run(phone, req.user.id);
    res.json({ phone });
  } catch (err) {
    next(err);
  }
});

/** Отвязать номер можно, если войти получится и без него: по логину или по почте. */
router.delete('/phone', (req, res) => {
  const row = me(req);
  if (!row.password_login && !row.email) {
    return res.status(400).json({ error: 'Номер — ваш способ входа: его можно сменить, но не убрать' });
  }
  db.prepare('UPDATE users SET phone = NULL WHERE id = ?').run(req.user.id);
  res.json({ phone: null });
});

/**
 * Приватность: время захода и номер. Любое подмножество полей — меняется
 * только присланное; неизвестное значение отклоняет запрос целиком.
 */
const PRIVACY_FIELDS = [
  { key: 'lastSeen', column: 'last_seen_privacy', options: LAST_SEEN_OPTIONS, label: 'Кто видит время захода' },
  { key: 'phoneFind', column: 'phone_find', options: PHONE_PRIVACY_OPTIONS, label: 'Кто найдёт по номеру' },
  { key: 'phoneShow', column: 'phone_show', options: PHONE_PRIVACY_OPTIONS, label: 'Кто видит номер' },
];

/**
 * Сменить логин. Старый ещё HOLD_DAYS дней закреплён за вами (usernames.js):
 * по нему никто не зарегистрируется, а вы можете к нему вернуться.
 */
router.put('/username', (req, res, next) => {
  try {
    const row = me(req);
    const username = v.username(req.body?.username);
    if (username === row.username) return res.status(400).json({ error: 'Это и так ваш логин' });
    if (usernameTaken(username, row.id)) return res.status(409).json({ error: 'Это имя пользователя уже занято' });
    const heldUntil = changeUsername(row.id, row.username, username);
    res.json({ user: publicUser(me(req)), previous: row.username, heldUntil, holdDays: HOLD_DAYS });
  } catch (err) {
    next(err);
  }
});

router.put('/privacy', (req, res) => {
  const given = PRIVACY_FIELDS.filter((f) => req.body?.[f.key] !== undefined);
  if (given.length === 0) return res.status(400).json({ error: 'Нечего менять' });
  for (const f of given) {
    if (!f.options.includes(req.body[f.key])) {
      return res.status(400).json({ error: `«${f.label}» — ${f.options.join(', ')}` });
    }
  }
  for (const f of given) {
    db.prepare(`UPDATE users SET ${f.column} = ? WHERE id = ?`).run(req.body[f.key], req.user.id);
  }
  const row = me(req);
  res.json({ lastSeen: row.last_seen_privacy, phoneFind: row.phone_find, phoneShow: row.phone_show });
});

/** Пароль — по текущему, а не по «забыли»: сеанс мог остаться открытым на чужом компьютере. */
async function passwordMatches(userId, candidate) {
  const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(userId);
  return typeof candidate === 'string' && candidate.length > 0 && verifyPassword(candidate, row.password_hash);
}

const hasOwnPassword = (userId) => hasPassword(db.prepare('SELECT password_hash FROM users WHERE id = ?').get(userId));

const otherSessions = (userId, token) =>
  db.prepare('DELETE FROM sessions WHERE user_id = ? AND token <> ?').run(userId, token).changes;

/**
 * Задать или сменить пароль. Сменить — по текущему; задать впервые (аккаунт
 * по коду, двухэтапная проверка ещё не включена) — без него: текущего нет.
 */
router.put('/password', async (req, res, next) => {
  try {
    const fresh = v.password(req.body?.newPassword);
    if (hasOwnPassword(req.user.id) && !(await passwordMatches(req.user.id, req.body?.currentPassword))) {
      return res.status(403).json({ error: WRONG_PASSWORD });
    }
    if (fresh === req.body.currentPassword) {
      return res.status(400).json({ error: 'Новый пароль совпадает с текущим' });
    }
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(await hashPassword(fresh), req.user.id);
    // Пароль меняют, когда боятся, что его знает кто-то ещё: остальные сеансы
    // и неиспользованные ссылки «забыли пароль» больше не должны работать.
    const ended = otherSessions(req.user.id, req.sessionToken);
    db.prepare('DELETE FROM password_resets WHERE user_id = ? AND used_at IS NULL').run(req.user.id);
    res.json({ ok: true, ended });
  } catch (err) {
    next(err);
  }
});

/**
 * Выключить двухэтапную проверку — только у аккаунта по номеру: у старого
 * пароль — это и есть вход по логину, без него аккаунт осиротел бы.
 */
router.delete('/password', async (req, res, next) => {
  try {
    const row = me(req);
    if (row.password_login) return res.status(400).json({ error: 'Пароль нужен для входа по логину — убрать его нельзя' });
    if (!hasPassword(row)) return res.status(400).json({ error: 'Пароля и так нет' });
    if (!(await passwordMatches(req.user.id, req.body?.currentPassword))) {
      return res.status(403).json({ error: WRONG_PASSWORD });
    }
    db.prepare("UPDATE users SET password_hash = '' WHERE id = ?").run(req.user.id);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

/* ─ Код из приложения (twoFactor.js) ───────────────────────────────────────
 * Подключение в два шага, как везде: сервер выдаёт секрет (и адрес для QR),
 * человек добавляет его в приложение и присылает первый код — только тогда
 * проверка включается. Иначе опечатка в секрете закрыла бы вход навсегда.
 */

const WRONG_CODE = 'Код не подходит — проверьте, что время на телефоне точное';

router.post('/2fa/setup', async (req, res, next) => {
  try {
    const row = me(req);
    if (twoFactorOn(row)) return res.status(400).json({ error: 'Вход с кодом уже включён' });
    // Пароль есть — подтвердить им: открытая чужая вкладка не должна включать
    // проверку, которая закроет владельцу вход.
    if (hasOwnPassword(row.id) && !(await passwordMatches(row.id, req.body?.password))) {
      return res.status(403).json({ error: WRONG_PASSWORD });
    }
    const secret = newSecret();
    db.prepare('UPDATE users SET totp_pending = ? WHERE id = ?').run(secret, row.id);
    res.json({ secret, uri: otpauthUri(row.username, secret) });
  } catch (err) {
    next(err);
  }
});

router.post('/2fa/enable', (req, res) => {
  const row = me(req);
  if (twoFactorOn(row)) return res.status(400).json({ error: 'Вход с кодом уже включён' });
  if (!row.totp_pending) return res.status(400).json({ error: 'Сначала получите новый секрет' });
  const step = matchTotp(row.totp_pending, req.body?.code);
  if (step == null) return res.status(403).json({ error: WRONG_CODE });
  db.prepare(`
    UPDATE users SET totp_secret = totp_pending, totp_pending = NULL, totp_enabled_at = ?, totp_last_step = ? WHERE id = ?
  `).run(nowIso(), step, row.id);
  res.json({ backupCodes: issueBackupCodes(row.id) });
});

/** Выключить — паролем (если он есть) и кодом: одной открытой вкладки мало. */
router.post('/2fa/disable', async (req, res, next) => {
  try {
    const row = me(req);
    if (!twoFactorOn(row)) return res.status(400).json({ error: 'Вход с кодом и так выключен' });
    if (hasOwnPassword(row.id) && !(await passwordMatches(row.id, req.body?.password))) {
      return res.status(403).json({ error: WRONG_PASSWORD });
    }
    if (!useSecondFactor(row, req.body?.code)) return res.status(403).json({ error: WRONG_CODE });
    db.prepare(`
      UPDATE users SET totp_secret = NULL, totp_pending = NULL, totp_enabled_at = NULL, totp_last_step = NULL WHERE id = ?
    `).run(row.id);
    db.prepare('DELETE FROM totp_backup_codes WHERE user_id = ?').run(row.id);
    db.prepare('DELETE FROM totp_tickets WHERE user_id = ?').run(row.id);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

/** Новые резервные коды — по коду из приложения; прежние перестают работать. */
router.post('/2fa/backup-codes', (req, res) => {
  const row = me(req);
  if (!twoFactorOn(row)) return res.status(400).json({ error: 'Вход с кодом выключен' });
  if (!useSecondFactor(row, req.body?.code)) return res.status(403).json({ error: WRONG_CODE });
  res.json({ backupCodes: issueBackupCodes(row.id) });
});

/* ─ Сеансы ────────────────────────────────────────────────────────────────
 * Токен сеанса — это и есть вход в аккаунт, наружу он не отдаётся даже
 * владельцу: у сеанса в ответе только rowid.
 */

/** Выгрузка своих данных одним JSON-файлом (см. exportData.js). */
router.get('/export', (req, res) => {
  const date = new Date().toISOString().slice(0, 10);
  res.set({
    'Content-Disposition': `attachment; filename="duet-${req.user.username}-${date}.json"`,
    'Cache-Control': 'no-store',
  });
  res.json(exportFor(req.user.id));
});

router.get('/sessions', (req, res) => {
  const rows = db.prepare(`
    SELECT rowid AS id, token, created_at, user_agent, last_used_at FROM sessions
    WHERE user_id = ? AND expires_at > ?
    ORDER BY created_at DESC
  `).all(req.user.id, nowIso());
  const sessions = rows
    .map((r) => ({
      id: r.id,
      current: r.token === req.sessionToken,
      createdAt: r.created_at,
      // Точность — час: чаще отметка не обновляется (auth.js).
      lastUsedAt: r.last_used_at ?? r.created_at,
      userAgent: r.user_agent ?? null,
    }))
    .sort((a, b) => Number(b.current) - Number(a.current));
  res.json({ sessions });
});

/** «Завершить все другие сеансы» — текущий остаётся. */
router.delete('/sessions', (req, res) => {
  res.json({ ok: true, ended: otherSessions(req.user.id, req.sessionToken) });
});

router.delete('/sessions/:id', (req, res) => {
  const id = Number.parseInt(req.params.id, 10);
  const row = Number.isSafeInteger(id)
    ? db.prepare('SELECT rowid AS id, token FROM sessions WHERE rowid = ? AND user_id = ?').get(id, req.user.id)
    : null;
  if (!row) return res.status(404).json({ error: 'Сеанс не найден' });
  if (row.token === req.sessionToken) {
    return res.status(400).json({ error: 'Это текущий сеанс — чтобы его закончить, нажмите «Выйти»' });
  }
  db.prepare('DELETE FROM sessions WHERE rowid = ?').run(row.id);
  res.json({ ok: true });
});

/* ─ Удаление аккаунта ─────────────────────────────────────────────────── */

const paths = (sql, ...params) => db.prepare(sql).all(...params).map((r) => r.p).filter(Boolean);

/**
 * Удаление — навсегда и целиком: записи, комментарии, сообщения (и в личных,
 * и в группах), каналы, подписки, файлы. Почти всё уносит каскад по внешним
 * ключам от users; руками — то, у чего ключа нет или где каскад неверен:
 *
 * - группа, где остались другие, не удаляется, а переходит старейшему
 *   участнику — как при выходе владельца; группа, где человек был один,
 *   удаляется;
 * - настройки, папки и закрепления других людей, указывающие на ушедшего,
 *   его каналы и удалённые группы (у них нет внешнего ключа);
 * - файлы на диске — после COMMIT, когда строк уже точно нет.
 */
function deleteAccount(me) {
  const dating = datingFiles(me);
  const files = {
    avatar: paths('SELECT avatar_path AS p FROM users WHERE id = ?', me),
    media: [
      ...paths('SELECT media_path AS p FROM posts WHERE author_id = ?', me),
      ...paths('SELECT cover_path AS p FROM users WHERE id = ?', me),
      ...paths('SELECT pm.path AS p FROM post_media pm JOIN posts po ON po.id = pm.post_id WHERE po.author_id = ?', me),
    ],
    attachment: [
      ...paths('SELECT attach_path AS p FROM messages WHERE from_id = ? OR to_id = ?', me, me),
      ...paths('SELECT attach_path AS p FROM chat_messages WHERE author_id = ?', me),
      ...paths(`
        SELECT p.attach_path AS p FROM channel_posts p JOIN channels c ON c.id = p.channel_id
        WHERE c.owner_id = ?
      `, me),
    ],
  };

  db.exec('BEGIN');
  try {
    const chats = db.prepare(`
      SELECT c.id, c.owner_id FROM chats c JOIN chat_members m ON m.chat_id = c.id AND m.user_id = ?
    `).all(me);
    for (const chat of chats) {
      const heir = heirOf(chat.id, me);
      if (heir != null) {
        if (chat.owner_id === me) {
          db.prepare('UPDATE chats SET owner_id = ? WHERE id = ?').run(heir, chat.id);
          db.prepare("UPDATE chat_members SET role = 'member' WHERE chat_id = ? AND user_id = ?").run(chat.id, heir);
        }
        continue;
      }
      files.attachment.push(...paths('SELECT attach_path AS p FROM chat_messages WHERE chat_id = ?', chat.id));
      db.prepare('DELETE FROM chats WHERE id = ?').run(chat.id);
      unpin('chat', chat.id);
      dropPrefs({ kind: 'chat', targetId: chat.id });
      dropDrafts('chat', chat.id);
    }

    for (const { id } of db.prepare('SELECT id FROM channels WHERE owner_id = ?').all(me)) {
      unpin('channel', id);
      dropPrefs({ kind: 'channel', targetId: id });
      dropDrafts('channel', id);
    }

    // Закреплённые его реплики в группах, которые остаются: сами реплики уйдут каскадом.
    db.prepare(`
      DELETE FROM pinned_messages
      WHERE kind = 'chat' AND message_id IN (SELECT id FROM chat_messages WHERE author_id = ?)
    `).run(me);
    // Пары ЛС с ним: ключ «меньший-больший».
    db.prepare(`DELETE FROM pinned_messages WHERE kind = 'dm' AND (scope_id LIKE ? OR scope_id LIKE ?)`)
      .run(`${me}-%`, `%-${me}`);
    dropPrefs({ kind: 'dm', targetId: me });
    // Чужие черновики ему; свои уйдут каскадом вместе со строкой users.
    dropDrafts('dm', me);
    // Логин удалённого тоже не достаётся другому сразу — см. usernames.js.
    holdUsername(db.prepare('SELECT username FROM users WHERE id = ?').get(me).username, me);

    db.prepare('DELETE FROM users WHERE id = ?').run(me);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  dating.forEach((p) => deleteUpload('dating', p));
  files.avatar.forEach((p) => deleteUpload('avatar', p));
  new Set(files.media).forEach((p) => deleteUpload('media', p));
  files.attachment.forEach(dropAttachment);
}

/** Удаление без пароля подтверждается кодом на свой номер или почту. */
router.post('/delete-code', async (req, res, next) => {
  try {
    const row = me(req);
    if (hasPassword(row)) return res.status(400).json({ error: 'Удаление подтверждается паролем' });
    const contact = contactOf(row);
    if (!contact) return res.status(400).json({ error: NO_PROOF });
    res.json({ ok: true, via: isEmail(contact) ? 'email' : 'phone', ...(await sendCode({ phone: contact, purpose: 'delete', userId: row.id })) });
  } catch (err) {
    next(err);
  }
});

router.delete('/', async (req, res, next) => {
  try {
    const row = me(req);
    if (hasPassword(row)) {
      if (!(await passwordMatches(req.user.id, req.body?.password))) {
        return res.status(403).json({ error: WRONG_PASSWORD });
      }
    } else {
      const contact = contactOf(row);
      if (!contact) return res.status(400).json({ error: NO_PROOF });
      checkCode({ phone: contact, purpose: 'delete', code: req.body?.code, userId: row.id });
    }
    deleteAccount(req.user.id);
    res.clearCookie(SESSION_COOKIE, { path: '/' });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});
