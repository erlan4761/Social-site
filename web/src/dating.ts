import type { DatingGoal } from './api';
import { plural } from './time';

/** Знакомства: подписи и правила анкеты — общие для экрана и витрины. */

export const ADULT = 18;
export const AGE_MAX = 99;
export const PHOTOS_MAX = 6;
export const INTERESTS_MAX = 8;
export const ABOUT_MAX = 500;

export const GOALS: Record<DatingGoal, string> = {
  relationship: 'Серьёзные отношения',
  dating: 'Свидания',
  friends: 'Дружба и общение',
  unsure: 'Пока не знаю',
};

/** Готовый список, а не поле: по одинаковым словам находятся общие интересы. */
export const INTERESTS = [
  'кино', 'музыка', 'концерты', 'книги', 'театр', 'искусство', 'фотография', 'танцы',
  'спорт', 'бег', 'йога', 'велосипед', 'горы', 'походы', 'путешествия', 'природа',
  'готовка', 'кофе', 'рестораны', 'вино', 'настолки', 'видеоигры', 'сериалы', 'аниме',
  'технологии', 'наука', 'языки', 'психология', 'мода', 'рукоделие', 'собаки', 'кошки',
];

export function ageOf(birthDate: string, now = new Date()) {
  const today = now.toISOString().slice(0, 10);
  return Number(today.slice(0, 4)) - Number(birthDate.slice(0, 4)) - (today.slice(5) < birthDate.slice(5) ? 1 : 0);
}

export const ageLabel = (age: number) => `${age} ${plural(age, 'год', 'года', 'лет')}`;

/** Самая поздняя дата рождения, с которой пускаем: сегодня исполнилось 18. */
export function latestBirthDate(now = new Date()) {
  const today = now.toISOString().slice(0, 10);
  return `${Number(today.slice(0, 4)) - ADULT}${today.slice(4)}`;
}
