import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError, type DatingCard, type DatingProfile } from '../api';
import { Dating } from './Dating';

const session = { user: { id: 7, username: 'nova', displayName: 'Нова' }, refreshBadges: vi.fn() };
vi.mock('../session', () => ({ useSession: () => session }));

const person = (id: number, name: string): DatingCard => ({
  id, name, age: 27, gender: 'f', city: 'Москва', goal: 'dating', about: 'Привет', interests: ['кино', 'горы'], photos: [{ id, url: `/${id}.png` }],
});
const me: DatingProfile = {
  ...person(1, 'Нова'), interests: ['кино'], birthDate: '1998-01-01', lookingFor: 'f', ageMin: 18, ageMax: 99, sameCity: false, hideKnown: true, paused: false,
};

const show = (path = '/dating') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/dating/:tab?" element={<Dating />} />
      </Routes>
    </MemoryRouter>,
  );

beforeEach(() => {
  HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) {
    this.open = true;
  };
  vi.restoreAllMocks();
  vi.spyOn(api, 'datingMe').mockResolvedValue({ profile: me });
  vi.spyOn(api, 'datingLikes').mockResolvedValue({ people: [] });
  vi.spyOn(api, 'datingMatches').mockResolvedValue({ matches: [] });
  vi.spyOn(api, 'datingPeople').mockResolvedValue({ people: [person(2, 'Вера'), person(3, 'Соня')] });
});

describe('знакомства', () => {
  it('анкеты нет — форма с именем из профиля; дальше просит фото', async () => {
    vi.spyOn(api, 'datingMe').mockResolvedValue({ profile: null });
    const save = vi.spyOn(api, 'saveDating').mockResolvedValue({ profile: { ...me, photos: [] } });
    show();
    expect(await screen.findByLabelText('Имя в анкете')).toHaveValue('Нова');
    fireEvent.change(screen.getByLabelText(/Дата рождения/), { target: { value: '1998-01-01' } });
    fireEvent.click(screen.getByLabelText('Женщина'));
    fireEvent.click(screen.getByLabelText('Всех'));
    fireEvent.change(screen.getByLabelText('Город'), { target: { value: 'Казань' } });
    fireEvent.click(screen.getByLabelText('горы'));
    fireEvent.click(screen.getByRole('button', { name: 'Дальше: фото' }));
    expect(await screen.findByRole('heading', { name: 'Добавьте фото' })).toBeInTheDocument();
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ gender: 'f', lookingFor: 'any', city: 'Казань', interests: ['горы'] }));
  });

  it('пропуск — следующая анкета, «вернуть» возвращает; взаимность — окно с перепиской', async () => {
    const vote = vi.spyOn(api, 'datingVote').mockResolvedValue({ match: null });
    vi.spyOn(api, 'undoDatingVote').mockResolvedValue({ person: person(2, 'Вера') });
    show();
    await screen.findByRole('article', { name: /Вера/ });
    fireEvent.click(screen.getByRole('button', { name: 'Пропустить' }));
    expect(screen.getByRole('article', { name: /Соня/ })).toBeInTheDocument();
    await waitFor(() => expect(vote).toHaveBeenCalledWith(2, false));
    fireEvent.click(screen.getByRole('button', { name: 'Вернуть пропущенного' }));
    await screen.findByRole('article', { name: /Вера/ });
    vote.mockResolvedValue({ match: { ...person(2, 'Вера'), username: 'vera' } });
    fireEvent.click(screen.getByRole('button', { name: 'Нравится' }));
    expect(await screen.findByRole('link', { name: 'Написать' })).toHaveAttribute('href', '/messages/vera');
  });

  it('ответ не дошёл — анкета возвращается с объяснением', async () => {
    vi.spyOn(api, 'datingVote').mockRejectedValue(new ApiError(429, 'На сегодня хватит'));
    show();
    await screen.findByRole('article', { name: /Вера/ });
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Нравится' })));
    expect(await screen.findByText('На сегодня хватит')).toBeInTheDocument();
    expect(screen.getByRole('article', { name: /Вера/ })).toBeInTheDocument();
  });

  it('на паузе анкет не видно', async () => {
    vi.spyOn(api, 'datingMe').mockResolvedValue({ profile: { ...me, paused: true } });
    show();
    expect(await screen.findByText('Анкета на паузе.')).toBeInTheDocument();
    expect(api.datingPeople).not.toHaveBeenCalled();
  });
});
