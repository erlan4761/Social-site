import { useCallback, useSyncExternalStore } from 'react';

/* Точки перелома — те же три, что записаны в дизайн-системе. В CSS они
   повторены числами: медиазапросы не умеют читать кастомные свойства.
     < 46rem   телефон  — одна колонка, липкая шапка, нижний таб-бар;
     46…78rem  планшет  — узкая полоса иконок, липкая шапка, правой зоны нет;
     >= 78rem  десктоп  — три зоны.
   Зачем это ещё и в JS, а не только в CSS: чтобы в DOM существовала ровно
   одна навигация. Спрятанный display:none дубль не читает диктор, но он
   мешает и тестам, и слоту правой зоны (архив обязан рендериться один раз). */
export const WIDE = '(min-width: 78rem)';
export const PHONE = '(max-width: 46rem)';

export function useMedia(query: string): boolean {
  const subscribe = useCallback(
    (notify: () => void) => {
      if (typeof matchMedia !== 'function') return () => {};
      const media = matchMedia(query);
      media.addEventListener('change', notify);
      return () => media.removeEventListener('change', notify);
    },
    [query],
  );

  return useSyncExternalStore(
    subscribe,
    () => (typeof matchMedia === 'function' ? matchMedia(query).matches : false),
    () => false,
  );
}
