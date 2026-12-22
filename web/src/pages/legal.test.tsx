import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { api } from '../api';
import { App } from '../App';

it.each([['/terms', 'Правила'], ['/privacy', 'Политика данных']])('%s открывается без входа', async (path, title) => {
  vi.spyOn(api, 'me').mockResolvedValue({ user: null });
  window.history.replaceState(null, '', path);
  render(<App />);
  expect(await screen.findByRole('heading', { level: 1, name: title })).toBeInTheDocument();
});
