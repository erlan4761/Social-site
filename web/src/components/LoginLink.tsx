import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';

/** Приглашение войти для гостя: после входа человек вернётся туда же, где читал. */
export function LoginLink({ to = '/login', className, children }: { to?: '/login' | '/register'; className?: string; children: ReactNode }) {
  const location = useLocation();
  return (
    <Link className={className} to={to} state={{ from: location.pathname + location.search }}>
      {children}
    </Link>
  );
}
