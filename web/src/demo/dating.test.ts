import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DatingForm } from '../api';
import { mockApi as api } from './mockApi';
import { seed } from './seed';

const year = new Date().getFullYear();
const form: DatingForm = {
  name: 'Ерлан', birthDate: `${year - 28}-01-01`, gender: 'm', lookingFor: 'f', goal: 'dating', city: 'Москва', about: '', interests: ['кофе'],
};
const photo = () => new File(['x'], 'me.png', { type: 'image/png' });
const join = async () => {
  await api.saveDating(form);
  await api.addDatingPhoto(photo());
};

beforeEach(() => {
  seed();
  URL.createObjectURL ??= () => `blob:${Math.random()}`;
});

describe('витрина: знакомства', () => {
  it('без анкеты и без фото подбора нет; младше 18 не пускает', async () => {
    await expect(api.datingPeople()).rejects.toMatchObject({ status: 409 });
    await expect(api.saveDating({ ...form, birthDate: `${year - 17}-01-01` })).rejects.toMatchObject({ status: 400 });
    await api.saveDating(form);
    await expect(api.datingPeople()).rejects.toMatchObject({ status: 409 });
    await api.addDatingPhoto(photo());
    expect((await api.datingPeople()).people.length).toBeGreaterThan(2);
  });

  it('подходят друг другу в обе стороны; свой город и общие интересы — вперёд; логина нет', async () => {
    await join();
    const { people } = await api.datingPeople();
    expect(people.every((p) => p.gender === 'f')).toBe(true);
    expect(people[0].city).toBe('Москва');
    expect(people[0]).not.toHaveProperty('username');
    await api.saveDatingSettings({ sameCity: true, ageMax: 26 });
    expect((await api.datingPeople()).people.map((p) => p.name)).toEqual(['Полина']);
  });

  it('пропуск можно вернуть; взаимность открывает переписку, человек пишет первым', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await join();
    const [first] = (await api.datingLikes()).people;
    expect((await api.badges()).dating).toBe(1);
    await api.datingVote(first.id, false);
    expect((await api.datingLikes()).people).toHaveLength(0);
    expect((await api.undoDatingVote()).person?.id).toBe(first.id);
    const { match } = await api.datingVote(first.id, true);
    expect(match?.username).toBe('kamila');
    await expect(api.undoDatingVote()).rejects.toMatchObject({ status: 404 });
    vi.advanceTimersByTime(5000);
    vi.useRealTimers();
    expect((await api.thread('kamila')).messages).toHaveLength(1);

    const [pair] = (await api.datingMatches()).matches;
    await api.endDatingMatch(pair.matchId);
    expect((await api.datingMatches()).matches).toHaveLength(0);
    expect((await api.datingPeople()).people.some((p) => p.id === first.id)).toBe(false);
  });

  it('заблокировали — из совпадений и подбора пропадает; анкета удаляется целиком', async () => {
    await join();
    await api.datingVote(1, true);
    await api.setBlock('kamila', true);
    expect((await api.datingMatches()).matches).toHaveLength(0);
    await api.deleteDating();
    expect((await api.datingMe()).profile).toBeNull();
  });
});
