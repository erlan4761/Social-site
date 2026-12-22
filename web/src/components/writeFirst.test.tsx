import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { api } from '../api';
import { WriteFirst } from './messenger/WriteFirst';

it('пустой список чатов предлагает людей — ссылкой сразу в переписку', async () => {
  vi.spyOn(api, 'suggestions').mockResolvedValue({
    users: [{ id: 2, username: 'marina', displayName: 'Марина', avatarUrl: null, bio: '', createdAt: '2026-01-01T00:00:00.000Z', followedByMe: false, followerCount: 5, mutualCount: 0, mutualName: null }],
  });
  render(<MemoryRouter><WriteFirst /></MemoryRouter>);
  expect(await screen.findByRole('link', { name: /Марина/ })).toHaveAttribute('href', '/messages/marina');
  expect(screen.getByText('5 подписчиков')).toBeInTheDocument();
});
