import { Link } from 'react-router-dom';

/** «Правила · Политика данных» — в подвале оболочек, настройках и на входе. */
export function LegalLinks({ className = 'legal-links' }: { className?: string }) {
  return (
    <p className={className}>
      <Link to="/terms">Правила</Link>
      <span aria-hidden="true"> · </span>
      <Link to="/privacy">Политика данных</Link>
    </p>
  );
}
