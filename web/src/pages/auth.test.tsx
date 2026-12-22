import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../api';
import { Auth } from './Auth';

const setUser = vi.fn();
vi.mock('../session', () => ({ useSession: () => ({ user: null, ready: true, setUser }) }));

const show = async (methods = { email: true, phone: true }) => {
  vi.spyOn(api, 'authMethods').mockResolvedValue(methods);
  await act(async () => {
    render(
      <MemoryRouter>
        <Auth mode="login" />
      </MemoryRouter>,
    );
  });
};
const click = (name: string) => act(async () => void fireEvent.click(screen.getByRole('button', { name })));

describe('экран входа', () => {
  beforeEach(() => void setUser.mockClear());

  it('почта → код → логин и имя → внутрь', async () => {
    const start = vi.spyOn(api, 'emailStart').mockResolvedValue({ ok: true, email: 'aida@example.test', expiresIn: 300, resendIn: 60 });
    const verify = vi.spyOn(api, 'emailVerify').mockResolvedValue({ status: 'signup', ticket: 'T' });
    const user = { id: 9, username: 'aida' } as never;
    const signup = vi.spyOn(api, 'emailSignup').mockResolvedValue({ user });
    await show();
    fireEvent.change(screen.getByLabelText('Почта'), { target: { value: 'Aida@example.test' } });
    await click('Получить код');
    expect(start).toHaveBeenCalledWith('Aida@example.test');
    expect(screen.getByText('aida@example.test')).toBeInTheDocument();
    await act(async () => void fireEvent.change(screen.getByLabelText('Код из письма'), { target: { value: '123456' } }));
    expect(verify).toHaveBeenCalledWith('aida@example.test', '123456');
    // Галочка про номер — только для регистрации по номеру.
    expect(screen.queryByText('Находить меня по номеру')).toBeNull();
    fireEvent.change(screen.getByLabelText('Имя пользователя'), { target: { value: 'aida' } });
    await click('Создать аккаунт');
    expect(signup).toHaveBeenCalledWith('T', 'aida', 'aida');
    expect(setUser).toHaveBeenCalledWith(user);
  });

  it('SMS не настроены — номер не предлагается', async () => {
    await show({ email: true, phone: false });
    expect(screen.queryByRole('button', { name: 'Войти по номеру телефона' })).toBeNull();
  });

  it('писем нет, SMS есть — сразу номер', async () => {
    await show({ email: false, phone: true });
    expect(screen.queryByLabelText('Почта')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Войти по почте' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Получить код' })).toBeInTheDocument();
  });
});
