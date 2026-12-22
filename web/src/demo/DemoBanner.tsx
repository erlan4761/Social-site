import { useEffect, useRef, useState } from 'react';
import { resetDemo } from './persist';

/**
 * Витрина обязана честно говорить, что она витрина: иначе человек решит, что
 * зарегистрировался, и удивится, что с другого устройства его записей нет.
 */
export function DemoBanner() {
  const ref = useRef<HTMLDivElement>(null);
  /** Первое нажатие «Начать заново» переспрашивает, второе — стирает. */
  const [sure, setSure] = useState(false);

  // Высота плашки уходит в --banner-h: мессенджер занимает ровно экран, и без
  // этой поправки его поле ввода уезжало бы под нижний край на высоту плашки.
  // Меряем, а не зашиваем число: на узком экране текст переносится.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const root = document.documentElement;
    // Вверх, а не offsetHeight: тот округляет до ближайшего, и лишние полпикселя
    // дробной высоты давали бы прокрутку страницы на один пиксель.
    const observer = new ResizeObserver(() =>
      root.style.setProperty('--banner-h', `${Math.ceil(el.getBoundingClientRect().height)}px`),
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      root.style.removeProperty('--banner-h');
    };
  }, []);

  if (import.meta.env.VITE_DEMO !== '1') return null;

  return (
    <div className="demo-banner" ref={ref}>
      <p>
        <strong>Демо.</strong> Всё, что вы делаете, видно только вам и хранится в этом браузере.{' '}
        <button
          className="btn link"
          type="button"
          onClick={() => {
            if (sure) void resetDemo();
            else setSure(true);
          }}
          onBlur={() => setSure(false)}
        >
          {sure ? 'Точно стереть всё?' : 'Начать заново'}
        </button>
      </p>
    </div>
  );
}
