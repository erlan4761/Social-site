import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api, type Post } from './api';
import { App } from './App';

const nina = { id: 2, username: 'nina', displayName: 'Нина', avatarUrl: null };
const post: Post = {
  id: 10, body: 'Утро на озере', createdAt: new Date().toISOString(), editedAt: null, likeCount: 3, commentCount: 0,
  likedByMe: false, bookmarkedByMe: false, media: null, author: nina,
};

describe('гость без входа', () => {
  beforeEach(() => {
    vi.spyOn(api, 'me').mockResolvedValue({ user: null });
    vi.spyOn(api, 'authMethods').mockResolvedValue({ email: true, phone: true });
  });

  it('читает запись по ссылке; вкладка названа по записи, разделов нет', async () => {
    vi.spyOn(api, 'post').mockResolvedValue({ post });
    vi.spyOn(api, 'comments').mockResolvedValue({ comments: [] });
    window.history.replaceState(null, '', '/p/10');
    render(<App />);
    expect(await screen.findByText('Утро на озере')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Войти' })).toBeInTheDocument();
    expect(await screen.findByText(/чтобы ответить/)).toBeInTheDocument();
    expect(screen.queryByRole('navigation')).toBeNull();
    expect(document.title).toBe('Нина: Утро на озере · Duet');
  });

  it('личное по-прежнему ведёт на вход', async () => {
    window.history.replaceState(null, '', '/bookmarks');
    render(<App />);
    await waitFor(() => expect(window.location.pathname).toBe('/login'));
  });
});
