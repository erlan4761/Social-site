import { Router } from 'express';
import multer from 'multer';
import { db, nowIso } from '../db.js';
import { requireAuth } from '../auth.js';
import { isBlockedPair } from '../blocks.js';
import { touchBadges } from '../live.js';
import { deleteUpload, storeUpload, uploadPath } from '../media.js';
import { notify } from '../notifications.js';
import {
  candidates, card, cityKey, deleteDatingProfile, GOALS, likers, matchesOf, pairOf, photosOf, PHOTOS_MAX,
  profileOf, readAges, readBirthDate, readInterests, setVote,
} from '../dating.js';
import * as v from '../validate.js';

/** Знакомства: своя анкета, подбор, симпатии, совпадения. Правила подбора — в dating.js. */
export const router = Router();
router.use(requireAuth);

const LIKES_PER_DAY = 100;
const UNDO_MS = 10 * 60_000;
const NOT_FOUND = 'Анкета не найдена';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024, files: 1 } });

const idOf = (value) => {
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
};

const oneOf = (value, list, message) => {
  if (!list.includes(value)) throw v.bad(message);
  return value;
};

/** Своя анкета — вместе с настройками подбора и датой рождения. */
const own = (p) => (p ? {
  ...card(p),
  birthDate: p.birth_date,
  lookingFor: p.looking_for,
  ageMin: p.age_min,
  ageMax: p.age_max,
  sameCity: Boolean(p.same_city),
  hideKnown: Boolean(p.hide_known),
  paused: Boolean(p.paused),
} : null);

const needProfile = (req, res, next) => {
  req.dating = profileOf(req.user.id);
  if (!req.dating) return res.status(409).json({ error: 'Сначала заполните анкету' });
  next();
};

const reply = (req, res, status = 200) => res.status(status).json({ profile: own(profileOf(req.user.id)) });

router.get('/me', (req, res) => reply(req, res));

/** Создать или изменить анкету. Дату рождения и пол после создания не меняют: по ним уже подбирали. */
router.put('/me', (req, res, next) => {
  try {
    const b = req.body ?? {};
    const before = profileOf(req.user.id);
    const city = v.str(b.city, 'город', { min: 2, max: 40 }).replace(/\s+/g, ' ');
    const values = {
      userId: req.user.id,
      name: v.str(b.name, 'имя', { min: 2, max: 30 }),
      lookingFor: oneOf(b.lookingFor, ['m', 'f', 'any'], 'Укажите, кого вы ищете'),
      goal: oneOf(b.goal, GOALS, 'Укажите цель знакомства'),
      city,
      cityKey: cityKey(city),
      about: v.str(b.about ?? '', 'о себе', { max: 500 }),
      interests: JSON.stringify(readInterests(b.interests ?? [])),
      now: nowIso(),
    };
    if (before) {
      db.prepare(`
        UPDATE dating_profiles SET name = :name, looking_for = :lookingFor, goal = :goal, city = :city,
          city_key = :cityKey, about = :about, interests = :interests, updated_at = :now
        WHERE user_id = :userId
      `).run(values);
      return reply(req, res);
    }
    db.prepare(`
      INSERT INTO dating_profiles
        (user_id, name, birth_date, gender, looking_for, goal, city, city_key, about, interests, created_at, updated_at)
      VALUES (:userId, :name, :birthDate, :gender, :lookingFor, :goal, :city, :cityKey, :about, :interests, :now, :now)
    `).run({
      ...values,
      birthDate: readBirthDate(b.birthDate),
      gender: oneOf(b.gender, ['m', 'f'], 'Укажите пол'),
    });
    reply(req, res, 201);
  } catch (err) {
    next(err);
  }
});

/** Кого показывать мне и кому показывать меня. */
router.put('/settings', needProfile, (req, res, next) => {
  try {
    const p = req.dating;
    const b = req.body ?? {};
    const [ageMin, ageMax] = readAges(b.ageMin ?? p.age_min, b.ageMax ?? p.age_max);
    const flag = (value, old) => (typeof value === 'boolean' ? Number(value) : old);
    db.prepare('UPDATE dating_profiles SET age_min = ?, age_max = ?, same_city = ?, hide_known = ?, paused = ? WHERE id = ?')
      .run(ageMin, ageMax, flag(b.sameCity, p.same_city), flag(b.hideKnown, p.hide_known), flag(b.paused, p.paused), p.id);
    reply(req, res);
  } catch (err) {
    next(err);
  }
});

router.delete('/me', needProfile, (req, res) => {
  deleteDatingProfile(req.user.id);
  touchBadges(req.user.id);
  res.json({ ok: true });
});

/* ─ Фото ──────────────────────────────────────────────────────────────── */

router.post('/photos', needProfile, upload.single('photo'), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Файл не получен' });
    const stored = await storeUpload(req.file.buffer, { allowedKinds: ['image'], into: 'dating' });
    // Считаем после записи файла: два запроса разом не должны перешагнуть предел.
    const info = db.prepare(`
      INSERT INTO dating_photos (profile_id, path, position)
      SELECT :id, :path, (SELECT COALESCE(MAX(position), 0) + 1 FROM dating_photos WHERE profile_id = :id)
      WHERE EXISTS (SELECT 1 FROM dating_profiles WHERE id = :id)
        AND (SELECT COUNT(*) FROM dating_photos WHERE profile_id = :id) < :max
    `).run({ id: req.dating.id, path: stored.filename, max: PHOTOS_MAX });
    if (info.changes === 0) {
      deleteUpload('dating', stored.filename);
      return res.status(400).json({ error: `Фотографий — не больше ${PHOTOS_MAX}` });
    }
    reply(req, res, 201);
  } catch (err) {
    next(err);
  }
});

router.delete('/photos/:id', needProfile, (req, res) => {
  const photo = db.prepare('SELECT id, path FROM dating_photos WHERE id = ? AND profile_id = ?').get(idOf(req.params.id), req.dating.id);
  if (!photo) return res.status(404).json({ error: 'Фото не найдено' });
  db.prepare('DELETE FROM dating_photos WHERE id = ?').run(photo.id);
  deleteUpload('dating', photo.path);
  reply(req, res);
});

/** Главное фото — первое в анкете. */
router.put('/photos/:id/main', needProfile, (req, res) => {
  const info = db.prepare(`
    UPDATE dating_photos SET position = (SELECT MIN(position) - 1 FROM dating_photos WHERE profile_id = :p)
    WHERE id = :id AND profile_id = :p
  `).run({ id: idOf(req.params.id), p: req.dating.id });
  if (info.changes === 0) return res.status(404).json({ error: 'Фото не найдено' });
  reply(req, res);
});

/** Фото анкет не лежат в открытой папке: их видят только те, у кого анкета есть самим, и модератор. */
router.get('/photos/:id', (req, res) => {
  const row = db.prepare(`
    SELECT f.path, p.user_id FROM dating_photos f JOIN dating_profiles p ON p.id = f.profile_id WHERE f.id = ?
  `).get(idOf(req.params.id));
  const me = req.user;
  const allowed = row && (row.user_id === me.id || me.moderator || (profileOf(me.id) && !isBlockedPair(me.id, row.user_id)));
  if (!allowed) return res.status(404).json({ error: 'Фото не найдено' });
  res.set('Cache-Control', 'private, max-age=86400');
  res.sendFile(uploadPath('dating', row.path), (err) => {
    if (err && !res.headersSent) res.status(404).json({ error: 'Фото не найдено' });
  });
});

/* ─ Подбор ────────────────────────────────────────────────────────────── */

router.get('/people', needProfile, (req, res) => {
  const p = req.dating;
  // Смотреть, оставаясь невидимкой, нельзя: это честно к тем, кто показался.
  if (p.paused) return res.status(409).json({ error: 'Анкета на паузе' });
  if (photosOf(p.id).length === 0) return res.status(409).json({ error: 'Добавьте хотя бы одно фото' });
  res.json({ people: candidates(p) });
});

router.get('/likes', needProfile, (req, res) => {
  res.json({ people: likers(req.user.id).map(card) });
});

router.post('/vote', needProfile, (req, res, next) => {
  try {
    const me = req.user.id;
    const like = req.body?.like;
    if (typeof like !== 'boolean') return res.status(400).json({ error: 'Нравится или нет?' });
    if (like && (req.dating.paused || photosOf(req.dating.id).length === 0)) {
      return res.status(409).json({ error: 'Анкета должна быть с фото и не на паузе' });
    }
    const other = db.prepare(`
      SELECT p.*, u.username FROM dating_profiles p JOIN users u ON u.id = p.user_id WHERE p.id = ? AND u.banned_at IS NULL
    `).get(idOf(req.body?.id));
    if (!other || other.user_id === me || isBlockedPair(me, other.user_id)) return res.status(404).json({ error: NOT_FOUND });

    const past = db.prepare('SELECT vote FROM dating_votes WHERE from_id = ? AND to_id = ?').get(me, other.user_id)?.vote;
    const [low, high] = pairOf(me, other.user_id);
    const matched = () => db.prepare('SELECT 1 FROM dating_matches WHERE low_id = ? AND high_id = ?').get(low, high);
    // Повтор ответа ничего не меняет: совпадение разрывают отдельно.
    if (past === 'gone' || matched()) return res.json({ match: null });

    if (like && past !== 'like') {
      const today = db.prepare("SELECT COUNT(*) AS c FROM dating_votes WHERE from_id = ? AND vote = 'like' AND created_at > ?")
        .get(me, new Date(Date.now() - 24 * 60 * 60_000).toISOString()).c;
      if (today >= LIKES_PER_DAY) return res.status(429).json({ error: 'На сегодня симпатий хватит. Продолжите завтра.' });
    }

    setVote(me, other.user_id, like ? 'like' : 'skip');
    const theirs = db.prepare('SELECT vote FROM dating_votes WHERE from_id = ? AND to_id = ?').get(other.user_id, me)?.vote;
    if (!like || theirs !== 'like') {
      if (like) touchBadges(other.user_id);
      return res.json({ match: null });
    }

    db.prepare('INSERT OR IGNORE INTO dating_matches (low_id, high_id, created_at) VALUES (?, ?, ?)').run(low, high, nowIso());
    // Своё совпадение человек видит сразу — помечаем просмотренным, событие шлём второму.
    db.prepare(`UPDATE dating_matches SET ${me === low ? 'seen_low' : 'seen_high'} = 1 WHERE low_id = ? AND high_id = ?`).run(low, high);
    notify({ userId: other.user_id, actorId: me, kind: 'dating_match' });
    touchBadges(other.user_id);
    res.json({ match: { ...card(other), username: other.username } });
  } catch (err) {
    next(err);
  }
});

/** Вернуть последнего пропущенного — случайный взмах не должен стоить знакомства. */
router.delete('/vote', needProfile, (req, res) => {
  const last = db.prepare('SELECT to_id, vote, created_at FROM dating_votes WHERE from_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1').get(req.user.id);
  if (last?.vote !== 'skip' || Date.now() - Date.parse(last.created_at) > UNDO_MS) {
    return res.status(404).json({ error: 'Возвращать некого' });
  }
  db.prepare('DELETE FROM dating_votes WHERE from_id = ? AND to_id = ?').run(req.user.id, last.to_id);
  const p = profileOf(last.to_id);
  res.json({ person: p && !isBlockedPair(req.user.id, last.to_id) ? card(p) : null });
});

/* ─ Совпадения ────────────────────────────────────────────────────────── */

router.get('/matches', needProfile, (req, res) => {
  res.json({
    matches: matchesOf(req.user.id).map((m) => ({
      ...card(m), matchId: m.match_id, username: m.username, matchedAt: m.matched_at, isNew: !m.seen,
    })),
  });
});

router.post('/matches/seen', needProfile, (req, res) => {
  db.prepare('UPDATE dating_matches SET seen_low = 1 WHERE low_id = ? AND seen_low = 0').run(req.user.id);
  db.prepare('UPDATE dating_matches SET seen_high = 1 WHERE high_id = ? AND seen_high = 0').run(req.user.id);
  touchBadges(req.user.id);
  res.json({ ok: true });
});

/** Разорвать совпадение: друг другу больше не показываем. Переписку закрывает блокировка. */
router.delete('/matches/:id', needProfile, (req, res) => {
  const me = req.user.id;
  const m = db.prepare('SELECT * FROM dating_matches WHERE id = :id AND (low_id = :me OR high_id = :me)').get({ id: idOf(req.params.id), me });
  if (!m) return res.status(404).json({ error: 'Совпадение не найдено' });
  db.prepare('DELETE FROM dating_matches WHERE id = ?').run(m.id);
  setVote(m.low_id, m.high_id, 'gone');
  setVote(m.high_id, m.low_id, 'gone');
  touchBadges(m.low_id === me ? m.high_id : m.low_id);
  res.json({ ok: true });
});
