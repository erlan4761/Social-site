import { Router } from 'express';
import { db, nowIso } from '../db.js';
import { assertNotBanned, createSession, selfUser, setSessionCookie, verifyPassword } from '../auth.js';
import {
  checkCode, dropTicket, failTicket, hasPassword, isEmail, issueTicket, normalizePhone, readTicket, sendCode,
} from '../phone.js';
import { notifyLogin } from '../notifications.js';
import { issueTwoFactorTicket, twoFactorOn } from '../twoFactor.js';
import { usernameTaken } from '../usernames.js';
import * as v from '../validate.js';

/**
 * Вход и регистрация по коду — как в Телеграме, одним путём. Адрес — номер
 * телефона (код в SMS) или почта (код письмом); правила у них одни, поэтому и
 * маршруты строит одна функция:
 *
 *   1. start  — адрес → код;
 *   2. verify — код верный → дальше одно из трёх:
 *        signed-in — аккаунт есть, пароля нет: сразу внутрь;
 *        password  — аккаунт есть и защищён паролем («двухэтапная проверка»);
 *        signup    — адрес новый: придумать логин и имя;
 *   3. password / signup — закончить вход по билету из шага 2.
 *
 * Старт одинаков для знакомого и незнакомого адреса: кто здесь
 * зарегистрирован, становится ясно только тому, кто получил код, — то есть
 * владельцу адреса.
 */

/**
 * Код и пароль пройдены: дальше — код из приложения, если он включён, иначе
 * сразу сеанс. Блокировка проверяется до билета, как и у входа по логину.
 */
const finish = (req, res, user) => {
  assertNotBanned(user);
  if (twoFactorOn(user)) return { status: 'two-factor', ticket: issueTwoFactorTicket(user.id) };
  return { status: 'signed-in', user: signIn(req, res, user) };
};

/** Открыть сеанс. `announce` — известить о входе остальные устройства (не при регистрации). */
const signIn = (req, res, user, { announce = true } = {}) => {
  assertNotBanned(user);
  setSessionCookie(res, createSession(user.id, req.get('user-agent')));
  if (announce) notifyLogin(user.id, req.get('user-agent'));
  return selfUser(user);
};

const PHONE = { field: 'phone', normalize: normalizePhone, taken: 'Этот номер уже зарегистрирован — войдите по нему заново' };
const EMAIL = { field: 'email', normalize: v.email, taken: 'Эта почта уже зарегистрирована — войдите по ней заново' };

function codeLogin(kind) {
  const router = Router();
  const byAddress = db.prepare(`SELECT * FROM users WHERE ${kind.field} = ?`);

  router.post('/start', async (req, res, next) => {
    try {
      const address = kind.normalize(req.body?.[kind.field]);
      res.json({ ok: true, [kind.field]: address, ...(await sendCode({ phone: address, purpose: 'login' })) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/verify', (req, res, next) => {
    try {
      const address = kind.normalize(req.body?.[kind.field]);
      checkCode({ phone: address, purpose: 'login', code: req.body?.code });
      const user = byAddress.get(address);
      if (!user) return res.json({ status: 'signup', ticket: issueTicket('signup', address) });
      if (hasPassword(user)) return res.json({ status: 'password', ticket: issueTicket('password', address, user.id) });
      res.json(finish(req, res, user));
    } catch (err) {
      next(err);
    }
  });

  router.post('/password', async (req, res, next) => {
    try {
      const ticket = readTicket(req.body?.ticket, 'password');
      const user = db.prepare('SELECT * FROM users WHERE id = ?').get(ticket.user_id);
      const password = String(req.body?.password ?? '');
      if (!user || !password || !(await verifyPassword(password, user.password_hash))) {
        failTicket(ticket);
        return res.status(403).json({ error: 'Пароль не подходит' });
      }
      dropTicket(ticket.token);
      res.json(finish(req, res, user));
    } catch (err) {
      next(err);
    }
  });

  router.post('/signup', (req, res, next) => {
    try {
      const ticket = readTicket(req.body?.ticket, 'signup');
      // Билет от почты не должен завести аккаунт «по номеру» — и наоборот.
      if (isEmail(ticket.phone) !== (kind === EMAIL)) throw v.bad('Вход устарел — начните заново');
      const username = v.username(req.body?.username);
      const displayName = v.str(req.body?.displayName || req.body?.username, 'имя', { min: 1, max: 40 });
      if (usernameTaken(username)) {
        return res.status(409).json({ error: 'Это имя пользователя уже занято' });
      }
      // Пока человек придумывал логин, адрес мог успеть кто-то занять.
      if (byAddress.get(ticket.phone)) {
        dropTicket(ticket.token);
        return res.status(409).json({ error: kind.taken });
      }
      // Пароля нет (его можно задать потом как двухэтапную проверку), и вход по
      // логину с паролем для такого аккаунта закрыт — только код на свой адрес.
      // Находиться по номеру — только если человек сам отметил это галочкой.
      const findable = kind === PHONE && req.body?.findable === true ? 'all' : 'nobody';
      const info = db.prepare(`
        INSERT INTO users (username, display_name, bio, email, password_hash, created_at, phone, password_login, phone_find)
        VALUES (?, ?, '', ?, '', ?, ?, 0, ?)
      `).run(username, displayName, kind === EMAIL ? ticket.phone : null, nowIso(), kind === PHONE ? ticket.phone : null, findable);
      dropTicket(ticket.token);
      const user = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
      // Первый вход нового аккаунта — не «вход с нового устройства»: других нет.
      res.status(201).json({ user: signIn(req, res, user, { announce: false }) });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

export const phoneRouter = codeLogin(PHONE);
export const emailRouter = codeLogin(EMAIL);
