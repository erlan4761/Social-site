/* Экран сломался — сервер узнаёт об этом сам, а не из жалобы. Уходит только
   описание ошибки, место в коде и начало адреса: ни кто, ни что на экране. */

const MAX_PER_VISIT = 5;

/** Не поломка: пропала связь, закрыли страницу, вышла новая версия, шумит браузер или расширение. */
const NOISE =
  /ResizeObserver loop|^Script error\.?$|Failed to fetch|Load failed|NetworkError|dynamically imported module|Importing a module script|preload CSS/i;

const seen = new Set<string>();

/** `/u/anna` → `/u/…`: дальше бывают логины и коды приглашений. */
const screen = () => {
  const [first = '', ...rest] = window.location.pathname.split('/').filter(Boolean);
  return `/${first}${rest.length ? '/…' : ''}`;
};

export function reportError(err: unknown) {
  if (!import.meta.env.PROD || import.meta.env.VITE_DEMO === '1') return;
  sendReport(err);
}

/** Отдельно от проверки сборки — чтобы проверять тестом. */
export function sendReport(err: unknown) {
  // Ответ сервера «нельзя» или «не найдено» — не поломка экрана.
  if (err instanceof Error && ['ApiError', 'AbortError', 'NotAllowedError'].includes(err.name)) return;
  const message = err instanceof Error ? `${err.name}: ${err.message}` : String(err ?? '');
  const stack = (err instanceof Error && err.stack) || '';
  if (!message || NOISE.test(message) || /-extension:\/\//.test(stack)) return;
  if (seen.has(message) || seen.size >= MAX_PER_VISIT) return;
  seen.add(message);
  void fetch('/api/client-errors', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: message.slice(0, 300),
      stack: stack.replaceAll(window.location.origin, '').slice(0, 2000),
      path: screen(),
    }),
    keepalive: true,
  }).catch(() => undefined);
}

export function watchErrors() {
  window.addEventListener('error', (e) => reportError(e.error ?? e.message));
  window.addEventListener('unhandledrejection', (e) => reportError(e.reason));
}
