import { useEffect, useId, useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useSession } from '../session';
import { Icon } from './Icon';
import { FOLLOWED_EVENT, SuggestedPeople } from './SuggestedPeople';

/** Подсказка — для новых: у давнего аккаунта без фото это выбор, а не забывчивость. */
const NEW_FOR_MS = 14 * 24 * 60 * 60_000;
const hideKey = (id: number) => `duet:first-steps-hidden:${id}`;

function hiddenFor(id: number) {
  try {
    return localStorage.getItem(hideKey(id)) != null;
  } catch {
    return false;
  }
}

/** Поле новой записи в ленте — туда ведут и подсказка, и кнопка в пустом профиле. */
export function focusComposer() {
  const field = document.getElementById('composer');
  field?.scrollIntoView?.({ block: 'center' });
  field?.focus();
}

/**
 * «С чего начать» — три дела нового человека: назваться, найти, кого читать,
 * и написать первую запись. Сделанное отмечается само; сделано всё или нажато
 * «Скрыть» — блока больше нет. `version` растёт, когда в ленте новая запись.
 */
export function FirstSteps({ version = 0 }: { version?: number }) {
  const { user } = useSession();
  const username = user && Date.now() - Date.parse(user.createdAt) < NEW_FOR_MS ? user.username : null;
  const [hidden, setHidden] = useState(() => (user ? hiddenFor(user.id) : true));
  const [counts, setCounts] = useState<{ posts: number; following: number } | null>(null);
  const [people, setPeople] = useState(false);
  const [follows, setFollows] = useState(0);
  const titleId = useId();

  useEffect(() => {
    const bump = () => setFollows((n) => n + 1);
    window.addEventListener(FOLLOWED_EVENT, bump);
    return () => window.removeEventListener(FOLLOWED_EVENT, bump);
  }, []);

  useEffect(() => {
    if (!username || hidden) return;
    let cancelled = false;
    api
      .profile(username)
      .then((res) => {
        if (!cancelled) setCounts({ posts: res.user.postCount ?? 0, following: res.user.followingCount ?? 0 });
      })
      // Молча: подсказка не стоит сообщения об ошибке над лентой.
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [username, hidden, version, follows]);

  if (!user || !username || hidden || !counts) return null;

  const steps: { key: string; done: boolean; title: string; hint: string; action: ReactNode }[] = [
    {
      key: 'profile',
      done: Boolean(user.avatarUrl && user.bio),
      title: 'Оформите профиль',
      hint: 'Фото и пара слов о себе: так вас узнают.',
      action: (
        <Link className="btn ghost small" to={`/u/${username}?edit=1`}>
          Заполнить
        </Link>
      ),
    },
    {
      key: 'people',
      done: counts.following > 0,
      title: 'Найдите, кого читать',
      hint: 'Их записи соберутся во вкладке «Подписки».',
      action: (
        <button className="btn ghost small" type="button" aria-expanded={people} onClick={() => setPeople((v) => !v)}>
          {people ? 'Свернуть' : 'Показать людей'}
        </button>
      ),
    },
    {
      key: 'post',
      done: counts.posts > 0,
      title: 'Напишите первую запись',
      hint: 'Хватит и одной строки или фотографии.',
      action: (
        <button className="btn ghost small" type="button" onClick={focusComposer}>
          Написать
        </button>
      ),
    },
  ];
  const done = steps.filter((s) => s.done).length;
  // Последним делом были подписки — не выдёргиваем список из-под руки.
  if (done === steps.length && !people) return null;

  function hide() {
    try {
      localStorage.setItem(hideKey(user!.id), '1');
    } catch {
      // Нет хранилища — скроем до перезагрузки.
    }
    setHidden(true);
  }

  return (
    <section className="first-steps" aria-labelledby={titleId}>
      <div className="suggest-head">
        <h2 className="suggest-title" id={titleId}>
          С чего начать
        </h2>
        <span className="first-steps-count">
          {done} из {steps.length}
        </span>
        <button className="post-delete" type="button" onClick={hide}>
          Скрыть
        </button>
      </div>
      <ol className="first-steps-list">
        {steps.map((s) => (
          <li key={s.key} className={s.done ? 'done' : undefined}>
            <span className="first-steps-mark">{s.done && <Icon name="check" size={14} />}</span>
            <span className="first-steps-text">
              <strong>
                {s.title}
                {s.done && <span className="sr-only"> — сделано</span>}
              </strong>
              {!s.done && <span>{s.hint}</span>}
            </span>
            {(!s.done || (s.key === 'people' && people)) && s.action}
            {s.key === 'people' && people && <SuggestedPeople variant="bare" />}
          </li>
        ))}
      </ol>
    </section>
  );
}
