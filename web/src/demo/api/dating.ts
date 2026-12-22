import { type DatingCard, type DatingForm, type DatingMatch, type DatingProfile, type DatingSettings } from '../../api';
import { ABOUT_MAX, ADULT, AGE_MAX, ageOf, GOALS, INTERESTS_MAX, PHOTOS_MAX } from '../../dating';
import { dispatchLive } from '../../live';
import { registerBlob } from '../blobs';
import { DATING_PEOPLE, type DatingPerson } from '../datingPeople';
import { blockedPair, byId, byName, requireMe } from '../model/people';
import { notify } from '../model/notifications';
import { type DbDatingProfile, type DbUser, db, days, ago, fail, id, NO_EXTRAS, tick } from '../store';

/** Знакомства витрины — как routes/dating.js, только на той стороне придуманные люди. */

const SKIP_MS = 30 * 864e5;
const UNDO_MS = 10 * 60_000;
const HELLO_MS = 4000;

const mine = (userId: number) => db.dating.profiles.find((p) => p.userId === userId);
const needProfile = () => {
  const u = requireMe()!;
  return { u, p: mine(u.id) ?? fail(409, 'Сначала заполните анкету') };
};

const cardOf = (p: DatingPerson): DatingCard => ({
  id: p.id, name: p.name, age: p.age, gender: p.gender, city: p.city, goal: p.goal, about: p.about, interests: p.interests,
  photos: p.photos.map((url, i) => ({ id: p.id * 10 + i, url })),
});

const own = (p: DbDatingProfile): DatingProfile => {
  const { userId: _, ...rest } = p;
  return { ...rest, age: ageOf(p.birthDate) };
};

const account = (p: DatingPerson) => byName(p.username);
const voteOf = (userId: number, personId: number) => db.dating.votes.find((v) => v.userId === userId && v.personId === personId);
const undecided = (userId: number, personId: number) => {
  const v = voteOf(userId, personId);
  return !v || (v.vote === 'skip' && Date.now() - Date.parse(v.at) > SKIP_MS);
};

/** Анкету убрал модератор, человек заблокирован или в блокировке со смотрящим. */
const visible = (userId: number, p: DatingPerson) => {
  const a = account(p);
  return !db.dating.removed.includes(p.id) && !a?.bannedAt && !(a && blockedPair(userId, a.id));
};

const suits = (me: DbDatingProfile, p: DatingPerson) =>
  (me.lookingFor === 'any' || p.gender === me.lookingFor) && (p.lookingFor === 'any' || p.lookingFor === me.gender);

const cityKey = (city: string) => city.toLowerCase().replaceAll('ё', 'е');

const likers = (me: DbDatingProfile) =>
  DATING_PEOPLE.filter((p) => p.likesYou === 'first' && suits(me, p) && visible(me.userId, p) && undecided(me.userId, p.id));

const matchesOf = (userId: number) =>
  db.dating.matches
    .filter((m) => m.userId === userId)
    .map((m) => ({ m, p: DATING_PEOPLE.find((x) => x.id === m.personId)! }))
    .filter(({ p }) => visible(userId, p))
    .sort((a, b) => b.m.id - a.m.id);

export function datingBadge(userId: number) {
  const p = mine(userId);
  return p ? likers(p).length + matchesOf(userId).filter(({ m }) => !m.seen).length : 0;
}

/** Аккаунт придуманного человека появляется, когда он понадобился: совпали или на анкету пожаловались. */
export function datingAccount(personId: number): DbUser | null {
  const p = DATING_PEOPLE.find((x) => x.id === personId);
  if (!p) return null;
  const known = account(p);
  if (known) return known;
  const user: DbUser = {
    id: id(), username: p.username, displayName: p.name, bio: p.about, avatarUrl: p.photos[0], createdAt: ago(days(90)),
    email: null, password: crypto.randomUUID(), lastSeenAt: ago(2),
  };
  db.users.push(user);
  return user;
}

export const datingPerson = (personId: number) => DATING_PEOPLE.find((x) => x.id === personId && !db.dating.removed.includes(x.id));

function sayHello(userId: number, person: DatingPerson, from: DbUser) {
  if (!person.hello) return;
  window.setTimeout(() => {
    if (!byId(userId) || blockedPair(userId, from.id) || !matchesOf(userId).some(({ p }) => p.id === person.id)) return;
    db.messages.push({
      id: id(), fromId: from.id, toId: userId, body: person.hello!, createdAt: new Date().toISOString(), readAt: null, ...NO_EXTRAS,
    });
    notify({ userId, actorId: from.id, kind: 'message' });
    dispatchLive({ t: 'dm', with: from.id });
    dispatchLive({ t: 'badges' });
  }, HELLO_MS);
}

function text(value: string, field: string, min: number, max: number) {
  const out = value.trim();
  if (out.length < min) fail(400, `«${field}»: минимум ${min} символов`);
  if (out.length > max) fail(400, `«${field}»: максимум ${max} символов`);
  return out;
}

const vote = (userId: number, personId: number, value: 'like' | 'skip' | 'gone') => {
  db.dating.votes = db.dating.votes.filter((v) => !(v.userId === userId && v.personId === personId));
  db.dating.votes.push({ userId, personId, vote: value, at: new Date().toISOString() });
};

export const datingApi = {
  datingMe: () => {
    const p = mine(requireMe()!.id);
    return tick({ profile: p ? own(p) : null });
  },

  saveDating: (form: DatingForm) => {
    const u = requireMe()!;
    const before = mine(u.id);
    const values = {
      name: text(form.name, 'имя', 2, 30),
      city: text(form.city, 'город', 2, 40),
      about: text(form.about, 'о себе', 0, ABOUT_MAX),
      lookingFor: form.lookingFor,
      goal: form.goal in GOALS ? form.goal : fail(400, 'Укажите цель знакомства'),
      interests: form.interests.length <= INTERESTS_MAX ? form.interests : fail(400, `Интересов — не больше ${INTERESTS_MAX}`),
    };
    if (before) {
      Object.assign(before, values);
      return tick({ profile: own(before) });
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.birthDate)) fail(400, 'Укажите дату рождения');
    if (ageOf(form.birthDate) < ADULT) fail(400, 'Знакомства только для взрослых: с 18 лет');
    if (ageOf(form.birthDate) > AGE_MAX) fail(400, 'Проверьте год рождения');
    const profile: DbDatingProfile = {
      ...values, id: id(), userId: u.id, birthDate: form.birthDate, gender: form.gender, photos: [],
      ageMin: ADULT, ageMax: AGE_MAX, sameCity: false, hideKnown: true, paused: false,
    };
    db.dating.profiles.push(profile);
    return tick({ profile: own(profile) });
  },

  saveDatingSettings: (settings: Partial<DatingSettings>) => {
    const { p } = needProfile();
    const next = { ...p, ...settings };
    if (next.ageMin < ADULT || next.ageMax > AGE_MAX || next.ageMin > next.ageMax) fail(400, `Возраст — от ${ADULT} до ${AGE_MAX}`);
    Object.assign(p, settings);
    return tick({ profile: own(p) });
  },

  deleteDating: () => {
    const { u } = needProfile();
    db.dating.profiles = db.dating.profiles.filter((x) => x.userId !== u.id);
    db.dating.votes = db.dating.votes.filter((x) => x.userId !== u.id);
    db.dating.matches = db.dating.matches.filter((x) => x.userId !== u.id);
    return tick({ ok: true as const });
  },

  addDatingPhoto: (file: Blob) => {
    const { p } = needProfile();
    if (!file.type.startsWith('image/')) fail(400, 'Нужна фотография');
    if (p.photos.length >= PHOTOS_MAX) fail(400, `Фотографий — не больше ${PHOTOS_MAX}`);
    p.photos = [...p.photos, { id: id(), url: registerBlob(file) }];
    return tick({ profile: own(p) });
  },

  removeDatingPhoto: (photoId: number) => {
    const { p } = needProfile();
    if (!p.photos.some((x) => x.id === photoId)) fail(404, 'Фото не найдено');
    p.photos = p.photos.filter((x) => x.id !== photoId);
    return tick({ profile: own(p) });
  },

  mainDatingPhoto: (photoId: number) => {
    const { p } = needProfile();
    const photo = p.photos.find((x) => x.id === photoId) ?? fail(404, 'Фото не найдено');
    p.photos = [photo, ...p.photos.filter((x) => x !== photo)];
    return tick({ profile: own(p) });
  },

  datingPeople: () => {
    const { p: me } = needProfile();
    if (me.paused) fail(409, 'Анкета на паузе');
    if (me.photos.length === 0) fail(409, 'Добавьте хотя бы одно фото');
    const near = (p: DatingPerson) => cityKey(p.city) === cityKey(me.city);
    const score = (p: DatingPerson) => p.interests.filter((x) => me.interests.includes(x)).length + (near(p) ? 3 : 0);
    const people = DATING_PEOPLE
      .filter((p) => suits(me, p) && visible(me.userId, p) && undecided(me.userId, p.id))
      .filter((p) => p.age >= me.ageMin && p.age <= me.ageMax && (!me.sameCity || near(p)))
      .sort((a, b) => score(b) - score(a))
      .slice(0, 10);
    return tick({ people: people.map(cardOf) });
  },

  datingLikes: () => tick({ people: likers(needProfile().p).map(cardOf) }),

  datingVote: (personId: number, like: boolean): Promise<{ match: (DatingCard & { username: string }) | null }> => {
    const { u, p: me } = needProfile();
    if (like && (me.paused || me.photos.length === 0)) fail(409, 'Анкета должна быть с фото и не на паузе');
    const person = datingPerson(personId) ?? fail(404, 'Анкета не найдена');
    if (voteOf(u.id, personId)?.vote === 'gone' || db.dating.matches.some((m) => m.userId === u.id && m.personId === personId)) {
      return tick({ match: null });
    }
    vote(u.id, personId, like ? 'like' : 'skip');
    if (!like || person.likesYou === 'no') return tick({ match: null });
    const user = datingAccount(personId)!;
    db.dating.matches.push({ id: id(), userId: u.id, personId, at: new Date().toISOString(), seen: true });
    sayHello(u.id, person, user);
    return tick({ match: { ...cardOf(person), username: user.username } });
  },

  undoDatingVote: (): Promise<{ person: DatingCard | null }> => {
    const { u } = needProfile();
    const last = db.dating.votes.filter((v) => v.userId === u.id).at(-1);
    if (last?.vote !== 'skip' || Date.now() - Date.parse(last.at) > UNDO_MS) fail(404, 'Возвращать некого');
    db.dating.votes = db.dating.votes.filter((v) => v !== last);
    const person = datingPerson(last!.personId);
    return tick({ person: person ? cardOf(person) : null });
  },

  datingMatches: () => {
    const { u } = needProfile();
    const matches: DatingMatch[] = matchesOf(u.id).map(({ m, p }) => ({
      ...cardOf(p), matchId: m.id, username: p.username, matchedAt: m.at, isNew: !m.seen,
    }));
    return tick({ matches });
  },

  seeDatingMatches: () => {
    const { u } = needProfile();
    for (const m of db.dating.matches) if (m.userId === u.id) m.seen = true;
    return tick({ ok: true as const });
  },

  endDatingMatch: (matchId: number) => {
    const { u } = needProfile();
    const m = db.dating.matches.find((x) => x.id === matchId && x.userId === u.id) ?? fail(404, 'Совпадение не найдено');
    db.dating.matches = db.dating.matches.filter((x) => x !== m);
    vote(u.id, m.personId, 'gone');
    return tick({ ok: true as const });
  },
};
