import { Component, lazy } from 'react';
import type { ComponentType, ReactNode } from 'react';
import { reportError } from './errorReport';

const RELOADED_KEY = 'duet:chunk-reload';
const RELOAD_PAUSE_MS = 60_000;

/**
 * Экран отдельным файлом: скачивается, когда его открыли.
 *
 * После выкладки у файлов новые имена, и вкладка, открытая со вчера, просит
 * уже удалённый. Лечится это перезагрузкой — один раз; если и после неё файла
 * нет, дело в связи, и ошибку показывает `PageBoundary`.
 */
export function lazyPage<K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K) {
  return lazy(async () => {
    try {
      return { default: (await load())[name] };
    } catch (err) {
      if (!reloadOnce()) throw err;
      return new Promise<never>(() => undefined); // страница уже перезагружается
    }
  });
}

function reloadOnce() {
  try {
    if (Date.now() - Number(sessionStorage.getItem(RELOADED_KEY) ?? 0) < RELOAD_PAUSE_MS) return false;
    sessionStorage.setItem(RELOADED_KEY, String(Date.now()));
  } catch {
    return false; // не запомнить, что уже перезагружались, — значит рискнуть бесконечным кругом
  }
  window.location.reload();
  return true;
}

/** Экран не загрузился — слова и кнопка вместо белой страницы. Другой адрес (`at`) пробует заново. */
export class PageBoundary extends Component<{ at: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(err: unknown) {
    reportError(err);
  }

  componentDidUpdate(prev: { at: string }) {
    if (this.state.failed && prev.at !== this.props.at) this.setState({ failed: false });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="empty flush" role="alert">
        <strong>Страница не открылась.</strong>
        <p>Проверьте связь и попробуйте ещё раз.</p>
        <button className="btn small" type="button" onClick={() => window.location.reload()}>
          Обновить
        </button>
      </div>
    );
  }
}
