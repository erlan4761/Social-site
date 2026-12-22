import { useEffect } from 'react';

/** Заголовок вкладки собирается из двух частей: экран называет себя, оболочка добавляет непрочитанное. */
let screen = '';
let unread = 0;

function apply() {
  const name = screen ? `${screen} · Duet` : 'Duet';
  document.title = unread > 0 ? `(${unread}) ${name}` : name;
}

/** Имя открытого экрана во вкладке и в истории браузера. Пока данных нет — пустая строка. */
export function usePageTitle(title: string) {
  useEffect(() => {
    screen = title;
    apply();
    return () => {
      // Следующий экран мог назваться раньше, чем этот ушёл, — чужое имя не трогаем.
      if (screen !== title) return;
      screen = '';
      apply();
    };
  }, [title]);
}

/** Сколько всего непрочитанного — числом перед именем: видно и из соседней вкладки. */
export function useTitleCount(count: number) {
  useEffect(() => {
    unread = count;
    apply();
    return () => {
      unread = 0;
      apply();
    };
  }, [count]);
}
