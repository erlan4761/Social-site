import { db, nowIso } from './db.js';
import { blockPairSql } from './blocks.js';
import { deleteUpload } from './media.js';
import { bad } from './validate.js';

/**
 * Знакомства: анкета отдельно от профиля соцсети. До взаимной симпатии другой
 * видит только анкету — ни логина, ни ссылки на профиль, поэтому и id наружу
 * уходит анкетный. Совпали — открывается обычная переписка, и профили видны.
 */
export const ADULT = 18;
const AGE_MAX = 99;
/** Через сколько дней пропущенного покажем снова: люди меняются, анкеты тоже. */
const SKIP_DAYS = 30;
export const PHOTOS_MAX = 6;
const INTERESTS_MAX = 8;
export const GOALS = ['relationship', 'dating', 'friends', 'unsure'];

const DAY_MS = 24 * 60 * 60_000;
const day = (date) => date.toISOString().slice(0, 10);

export function ageOf(birthDate, now = new Date()) {
  const today = day(now);
  return Number(today.slice(0, 4)) - Number(birthDate.slice(0, 4)) - (today.slice(5) < birthDate.slice(5) ? 1 : 0);
}

/** Кто родился в этот день или раньше, тому уже исполнилось `years`. */
function bornBy(years, now = new Date()) {
  const today = day(now);
  return `${String(Number(today.slice(0, 4)) - years).padStart(4, '0')}${today.slice(4)}`;
}

export function readBirthDate(value) {
  const date = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00Z`) : null;
  if (!date || Number.isNaN(date.getTime()) || day(date) !== value) throw bad('Укажите дату рождения');
  const age = ageOf(value);
  if (age > AGE_MAX) throw bad('Проверьте год рождения');
  if (age < ADULT) throw bad('Знакомства только для взрослых: с 18 лет');
  return value;
}

export function readInterests(value) {
  if (!Array.isArray(value)) throw bad('Интересы — список');
  const out = [...new Set(value.map((x) => String(x ?? '').trim().toLowerCase()).filter(Boolean))];
  if (out.length > INTERESTS_MAX) throw bad(`Интересов — не больше ${INTERESTS_MAX}`);
  if (out.some((x) => !/^[\p{L}\d -]{2,24}$/u.test(x))) throw bad('Интерес — одно-два слова');
  return out;
}

export function readAges(min, max) {
  if (![min, max].every((n) => Number.isInteger(n) && n >= ADULT && n <= AGE_MAX) || min > max) {
    throw bad(`Возраст — от ${ADULT} до ${AGE_MAX}`);
  }
  return [min, max];
}

export const cityKey = (city) => city.toLowerCase().replaceAll('ё', 'е');

export const profileOf = (userId) => db.prepare('SELECT * FROM dating_profiles WHERE user_id = ?').get(userId);
export const photosOf = (profileId) =>
  db.prepare('SELECT id, path FROM dating_photos WHERE profile_id = ? ORDER BY position, id').all(profileId);

/** Анкета глазами другого человека: возраст вместо даты рождения, без логина. */
export const card = (p) => ({
  id: p.id,
  name: p.name,
  age: ageOf(p.birth_date),
  gender: p.gender,
  city: p.city,
  goal: p.goal,
  about: p.about,
  interests: JSON.parse(p.interests),
  photos: photosOf(p.id).map((x) => ({ id: x.id, url: `/api/dating/photos/${x.id}` })),
});

/** Живая анкета: не на паузе, с фото, человек не заблокирован модератором и не в блокировке со смотрящим. */
const VISIBLE = `
  p.paused = 0
  AND EXISTS (SELECT 1 FROM dating_photos f WHERE f.profile_id = p.id)
  AND u.banned_at IS NULL
  AND ${blockPairSql('p.user_id')}`;

const skippedSince = () => new Date(Date.now() - SKIP_DAYS * DAY_MS).toISOString();

/** Я ещё не решил про этого человека (старый пропуск не в счёт). */
const UNDECIDED = `NOT EXISTS (
  SELECT 1 FROM dating_votes v WHERE v.from_id = :viewerId AND v.to_id = p.user_id
    AND (v.vote <> 'skip' OR v.created_at > :skippedSince))`;

/** Кого показать: подходим друг другу в обе стороны — по полу, возрасту и городу. */
export function candidates(mine, limit = 10) {
  const rows = db.prepare(`
    SELECT p.*, p.city_key = :city AS near
    FROM dating_profiles p JOIN users u ON u.id = p.user_id
    WHERE p.user_id <> :viewerId AND ${VISIBLE} AND ${UNDECIDED}
      AND (:lookingFor = 'any' OR p.gender = :lookingFor)
      AND (p.looking_for = 'any' OR p.looking_for = :gender)
      AND p.birth_date <= :bornBy AND p.birth_date > :bornAfter
      AND :age BETWEEN p.age_min AND p.age_max
      AND (:sameCity = 0 OR p.city_key = :city)
      AND (p.same_city = 0 OR p.city_key = :city)
      AND NOT EXISTS (
        SELECT 1 FROM dating_votes v WHERE v.from_id = p.user_id AND v.to_id = :viewerId
          AND (v.vote = 'gone' OR (v.vote = 'skip' AND v.created_at > :skippedSince)))
      AND ((p.hide_known = 0 AND :hideKnown = 0) OR NOT EXISTS (
        SELECT 1 FROM follows w
        WHERE (w.follower_id = :viewerId AND w.followee_id = p.user_id)
           OR (w.follower_id = p.user_id AND w.followee_id = :viewerId)))
    ORDER BY near DESC, u.last_seen_at DESC
    LIMIT 200
  `).all({
    viewerId: mine.user_id,
    skippedSince: skippedSince(),
    lookingFor: mine.looking_for,
    gender: mine.gender,
    age: ageOf(mine.birth_date),
    bornBy: bornBy(mine.age_min),
    bornAfter: bornBy(mine.age_max + 1),
    sameCity: mine.same_city,
    city: mine.city_key,
    hideKnown: mine.hide_known,
  });
  // Общие интересы — вперёд; при равных порядок прежний: свой город, кто заходил недавно.
  const own = new Set(JSON.parse(mine.interests));
  const common = (p) => JSON.parse(p.interests).filter((x) => own.has(x)).length;
  return rows
    .map((p) => ({ p, score: common(p) + (p.near ? 3 : 0) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ p }) => card(p));
}

/** Кому понравилась моя анкета, а я ещё не ответил. */
export const likers = (userId) => db.prepare(`
  SELECT p.* FROM dating_votes l
  JOIN dating_profiles p ON p.user_id = l.from_id
  JOIN users u ON u.id = p.user_id
  WHERE l.to_id = :viewerId AND l.vote = 'like' AND ${VISIBLE} AND ${UNDECIDED}
  ORDER BY l.created_at DESC LIMIT 100
`).all({ viewerId: userId, skippedSince: skippedSince() });

/** Совпадения: анкета и человек из соцсети — после взаимной симпатии это уже можно. */
export const matchesOf = (userId) => db.prepare(`
  SELECT m.id AS match_id, m.created_at AS matched_at, p.*, u.username,
         CASE WHEN m.low_id = :viewerId THEN m.seen_low ELSE m.seen_high END AS seen
  FROM dating_matches m
  JOIN users u ON u.id = CASE WHEN m.low_id = :viewerId THEN m.high_id ELSE m.low_id END
  JOIN dating_profiles p ON p.user_id = u.id
  WHERE (m.low_id = :viewerId OR m.high_id = :viewerId)
    AND u.banned_at IS NULL AND ${blockPairSql('u.id')}
  ORDER BY m.id DESC
`).all({ viewerId: userId });

/** Число у раздела: ждут ответа и новые совпадения. Без анкеты — ноль. */
export function datingBadge(userId) {
  if (!profileOf(userId)) return 0;
  return likers(userId).length + matchesOf(userId).filter((m) => !m.seen).length;
}

export const pairOf = (a, b) => (a < b ? [a, b] : [b, a]);

export function setVote(fromId, toId, vote) {
  db.prepare(`
    INSERT INTO dating_votes (from_id, to_id, vote, created_at) VALUES (?, ?, ?, ?)
    ON CONFLICT (from_id, to_id) DO UPDATE SET vote = excluded.vote, created_at = excluded.created_at
  `).run(fromId, toId, vote, nowIso());
}

export const datingFiles = (userId) => db.prepare(`
  SELECT f.path FROM dating_photos f JOIN dating_profiles p ON p.id = f.profile_id WHERE p.user_id = ?
`).all(userId).map((r) => r.path);

/** Анкета уходит целиком: фото, симпатии в обе стороны, совпадения. Переписки остаются. */
export function deleteDatingProfile(userId) {
  const files = datingFiles(userId);
  db.exec('BEGIN');
  try {
    db.prepare('DELETE FROM dating_votes WHERE from_id = :id OR to_id = :id').run({ id: userId });
    db.prepare('DELETE FROM dating_matches WHERE low_id = :id OR high_id = :id').run({ id: userId });
    db.prepare('DELETE FROM dating_profiles WHERE user_id = ?').run(userId);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  for (const path of files) deleteUpload('dating', path);
}
