import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api, type User } from '../api';
import { FirstSteps } from './FirstSteps';
import { FOLLOWED_EVENT } from './SuggestedPeople';

const day = 24 * 60 * 60_000;
let me: User;
vi.mock('../session', () => ({ useSession: () => ({ user: me }) }));

const counts = (postCount: number, followingCount: number) => ({ user: { ...me, postCount, followingCount } });
const card = () => screen.queryByRole('region', { name: 'С чего начать' });
const show = (version = 0) => (
  <MemoryRouter>
    <FirstSteps version={version} />
  </MemoryRouter>
);

describe('с чего начать', () => {
  beforeEach(() => {
    localStorage.clear();
    me = { id: 7, username: 'nova', displayName: 'Нова', bio: '', avatarUrl: null, createdAt: new Date().toISOString() };
  });

  it('новому — три дела; подписка и запись отмечаются сами', async () => {
    const profile = vi.spyOn(api, 'profile').mockResolvedValue(counts(0, 0));
    const { rerender } = render(show());
    expect(await screen.findByText('0 из 3')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Заполнить' })).toHaveAttribute('href', '/u/nova?edit=1');
    profile.mockResolvedValue(counts(0, 1));
    act(() => void window.dispatchEvent(new Event(FOLLOWED_EVENT)));
    expect(await screen.findByText('1 из 3')).toBeInTheDocument();
    profile.mockResolvedValue(counts(1, 1));
    rerender(show(1));
    expect(await screen.findByText('2 из 3')).toBeInTheDocument();
  });

  it('всё сделано — блока нет', async () => {
    me = { ...me, bio: 'Снимаю', avatarUrl: '/a.png' };
    const profile = vi.spyOn(api, 'profile').mockResolvedValue(counts(1, 1));
    render(show());
    await act(async () => void (await profile.mock.results[0]?.value));
    expect(card()).toBeNull();
  });

  it('«Скрыть» запоминается', async () => {
    const profile = vi.spyOn(api, 'profile').mockResolvedValue(counts(0, 0));
    const { unmount } = render(show());
    fireEvent.click(await screen.findByRole('button', { name: 'Скрыть' }));
    expect(card()).toBeNull();
    unmount();
    profile.mockClear();
    render(show());
    await waitFor(() => expect(card()).toBeNull());
    expect(profile).not.toHaveBeenCalled();
  });

  it('давнему аккаунту не показывается', () => {
    me = { ...me, createdAt: new Date(Date.now() - 30 * day).toISOString() };
    const profile = vi.spyOn(api, 'profile').mockClear();
    render(show());
    expect(card()).toBeNull();
    expect(profile).not.toHaveBeenCalled();
  });
});
