import type { DatingGoal, DatingWant } from '../api';
import { scene, type Scene } from './media';
import { portrait, type Look } from './portrait';

/** Придуманные анкеты витрины. Состояние (кто кому понравился) — в db.dating, здесь только сами люди. */
export type DatingPerson = {
  id: number;
  username: string;
  name: string;
  age: number;
  gender: 'm' | 'f';
  lookingFor: DatingWant;
  city: string;
  goal: DatingGoal;
  about: string;
  interests: string[];
  photos: string[];
  /** Понравились им сразу; ответят взаимностью; не ответят. */
  likesYou: 'first' | 'back' | 'no';
  /** Первое сообщение после совпадения. */
  hello?: string;
};

const LOOKS: Record<string, Look> = {
  kamila: { hair: 'waves', hairColor: '#3a221b', skin: '#f0c5a4', top: '#c8553d', sky: ['#f6c89f', '#e08e79'] },
  vera: { hair: 'bob', hairColor: '#a4532a', skin: '#f7d6bd', top: '#2f6f73', sky: ['#cfe3df', '#7fb0a8'] },
  dinara: { hair: 'long', hairColor: '#17141a', skin: '#e9b992', top: '#e8dfd0', sky: ['#8d9fd6', '#4c5a96'] },
  sonya: { hair: 'curly', hairColor: '#6b3a1f', skin: '#edbd97', top: '#3f4f8c', sky: ['#f4e0a8', '#e3b25c'], glasses: true },
  polina: { hair: 'bun', hairColor: '#d8a24a', skin: '#fadcc6', top: '#6b4e9c', sky: ['#e6d4ef', '#a88cc4'] },
  zhanna: { hair: 'long', hairColor: '#4a2a1c', skin: '#d9a57c', top: '#1f3d36', sky: ['#a9d3b0', '#4f8f6b'] },
  lika: { hair: 'bob', hairColor: '#20202a', skin: '#f3cfb4', top: '#d94f70', sky: ['#f7c6cf', '#d57f94'], glasses: true },
  timur: { hair: 'short', hairColor: '#1d1714', skin: '#dba87f', top: '#24425c', sky: ['#a9cbe3', '#5b88ad'], beard: true },
  mark: { hair: 'crop', hairColor: '#7a4a26', skin: '#f3cdaf', top: '#8c5c1e', sky: ['#e9d8b4', '#c49a5a'], glasses: true },
  artem: { hair: 'curly', hairColor: '#2a1c17', skin: '#e8b78f', top: '#3b6b3b', sky: ['#cbe0b8', '#7ba462'] },
  ruslan: { hair: 'short', hairColor: '#0f0f12', skin: '#c98f66', top: '#e6e2d8', sky: ['#5a6aa8', '#2d376a'] },
  gleb: { hair: 'crop', hairColor: '#c08a3e', skin: '#f8d9c2', top: '#a4562c', sky: ['#bfe0e6', '#6ba3b0'], beard: true },
  daniyar: { hair: 'short', hairColor: '#1b1512', skin: '#deb089', top: '#5b3a78', sky: ['#f0c9a0', '#c07a58'], glasses: true },
};

type Row = Omit<DatingPerson, 'id' | 'photos'> & { scenes: Scene[] };

const ROWS: Row[] = [
  { username: 'kamila', name: 'Камила', age: 27, gender: 'f', lookingFor: 'any', city: 'Москва', goal: 'relationship', likesYou: 'first', scenes: ['embankment'], interests: ['кино', 'кофе', 'путешествия', 'собаки'], about: 'Архитектор. По воскресеньям обхожу дворы и фотографирую подъезды. Ищу того, кто не торопит на прогулке.', hello: 'Привет! Раз уж мы совпали: какой двор в городе самый красивый?' },
  { username: 'timur_k', name: 'Тимур', age: 31, gender: 'm', lookingFor: 'any', city: 'Москва', goal: 'relationship', likesYou: 'first', scenes: ['mountains'], interests: ['горы', 'готовка', 'книги', 'велосипед'], about: 'Врач скорой. После смены готовлю плов на всех, кто рядом. Умею слушать и рано вставать.', hello: 'Привет! Рад совпадению. Горы или море?' },
  { username: 'vera_m', name: 'Вера', age: 30, gender: 'f', lookingFor: 'm', city: 'Санкт-Петербург', goal: 'dating', likesYou: 'back', scenes: ['desk'], interests: ['книги', 'театр', 'вино', 'кошки'], about: 'Редактирую чужие романы и пишу свой, третий год одну главу. Кот Гоголь передаёт привет.', hello: 'Здравствуйте! Кот одобрил вашу анкету, а он придирчив.' },
  { username: 'mark_l', name: 'Марк', age: 28, gender: 'm', lookingFor: 'f', city: 'Санкт-Петербург', goal: 'dating', likesYou: 'back', scenes: ['desk'], interests: ['настолки', 'наука', 'кофе', 'сериалы'], about: 'Преподаю физику и объясняю её на примере варки кофе. Собираю компанию на настолки по пятницам.', hello: 'Привет! Есть важный вопрос: фильтр или эспрессо?' },
  { username: 'dinara', name: 'Динара', age: 25, gender: 'f', lookingFor: 'm', city: 'Бишкек', goal: 'unsure', likesYou: 'back', scenes: ['lake', 'mountains'], interests: ['горы', 'походы', 'языки', 'музыка'], about: 'Вожу людей в горы и учу корейский. Лучший вечер: палатка, чай и ни одной полоски связи.', hello: 'Салам! Рюкзак у тебя есть или будем искать?' },
  { username: 'artem_r', name: 'Артём', age: 26, gender: 'm', lookingFor: 'f', city: 'Бишкек', goal: 'unsure', likesYou: 'back', scenes: ['lake'], interests: ['походы', 'фотография', 'музыка', 'собаки'], about: 'Снимаю на плёнку, поэтому помню каждый кадр. Пёс Байкал выбирает маршрут, я несу еду.', hello: 'Привет! Байкал спрашивает, любишь ли ты собак.' },
  { username: 'sonya_v', name: 'Соня', age: 29, gender: 'f', lookingFor: 'any', city: 'Казань', goal: 'friends', likesYou: 'no', scenes: ['city'], interests: ['технологии', 'видеоигры', 'аниме', 'настолки'], about: 'Делаю игры и проигрываю в чужие. Ищу людей, с которыми можно молчать в одном чате.' },
  { username: 'ruslan_a', name: 'Руслан', age: 33, gender: 'm', lookingFor: 'f', city: 'Казань', goal: 'relationship', likesYou: 'back', scenes: ['city'], interests: ['бег', 'спорт', 'рестораны', 'кино'], about: 'Бегаю марафоны, но на свидания прихожу шагом. Знаю, где в городе лучший эчпочмак.', hello: 'Привет! Спорим, угадаю твоё любимое место в городе?' },
  { username: 'polina_s', name: 'Полина', age: 24, gender: 'f', lookingFor: 'm', city: 'Москва', goal: 'dating', likesYou: 'back', scenes: ['embankment'], interests: ['танцы', 'концерты', 'мода', 'кофе'], about: 'Танцую линди-хоп и шью юбки, в которых удобно крутиться. Научу основному шагу за десять минут.', hello: 'Привет! Танцуешь? Правильный ответ: пока нет.' },
  { username: 'gleb_o', name: 'Глеб', age: 35, gender: 'm', lookingFor: 'any', city: 'Москва', goal: 'friends', likesYou: 'no', scenes: ['embankment'], interests: ['велосипед', 'искусство', 'психология', 'кошки'], about: 'Реставрирую мебель. Дома шесть стульев, и все разные. Переехал недавно, собираю своих людей.' },
  { username: 'zhanna_t', name: 'Жанна', age: 34, gender: 'f', lookingFor: 'm', city: 'Алматы', goal: 'relationship', likesYou: 'back', scenes: ['mountains'], interests: ['йога', 'природа', 'готовка', 'психология'], about: 'Держу маленькую пекарню. Встаю в четыре, зато вечера свободны. Ценю прямоту и хороший хлеб.', hello: 'Здравствуйте! С корицей или с кардамоном?' },
  { username: 'daniyar', name: 'Данияр', age: 29, gender: 'm', lookingFor: 'f', city: 'Алматы', goal: 'dating', likesYou: 'back', scenes: ['mountains', 'city'], interests: ['технологии', 'горы', 'концерты', 'языки'], about: 'Пишу код днём, песни ночью. Одну из них даже поют друзья. Покажу город с крыши.', hello: 'Привет! Какая песня у тебя сейчас на повторе?' },
  { username: 'lika_n', name: 'Лика', age: 38, gender: 'f', lookingFor: 'any', city: 'Новосибирск', goal: 'unsure', likesYou: 'back', scenes: ['desk'], interests: ['наука', 'книги', 'театр', 'рукоделие'], about: 'Биолог. Рассказываю детям про медуз и вяжу их же. Ищу того, кто спросит «почему» и дослушает.', hello: 'Привет! Знаете, что у медузы нет мозга, а живёт она прекрасно?' },
];

const lookOf = (username: string) => LOOKS[username.split('_')[0]];

export const DATING_PEOPLE: DatingPerson[] = ROWS.map(({ scenes, ...row }, i) => ({
  ...row,
  id: i + 1,
  photos: [portrait(lookOf(row.username)), ...scenes.map(scene)],
}));
