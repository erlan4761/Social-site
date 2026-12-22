import { Suspense } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { PageBoundary } from '../lazyPage';
import { LegalLinks } from './LegalLinks';
import { LoginLink } from './LoginLink';

/**
 * Оболочка для гостя: человеку прислали ссылку на запись, профиль или тег —
 * он читает сразу, без входа. Разделов здесь нет: все они личные.
 */
export function GuestShell() {
  const { pathname } = useLocation();
  return (
    <>
      <a className="skip-link" href="#content">
        Перейти к содержимому
      </a>
      <div className="shell guest">
        <header className="topbar">
          <Link className="wordmark" to="/login">
            duet
          </Link>
          <LoginLink className="btn ghost small">Войти</LoginLink>
          <LoginLink className="btn small" to="/register">
            Создать аккаунт
          </LoginLink>
        </header>
        <main className="main" id="content" tabIndex={-1}>
          <PageBoundary at={pathname}>
            <Suspense fallback={null}>
              <Outlet />
            </Suspense>
          </PageBoundary>
        </main>
        <LegalLinks className="legal-links guest-foot" />
      </div>
    </>
  );
}
