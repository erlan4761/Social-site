import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type Suggestion } from '../../api';
import { Monogram } from '../Monogram';
import { reasonOf } from '../SuggestedPeople';

/** Пустой список чатов: вместо «здесь ничего нет» — люди, которым можно написать прямо сейчас. */
export function WriteFirst() {
  const [people, setPeople] = useState<Suggestion[]>([]);

  useEffect(() => {
    let cancelled = false;
    api
      .suggestions()
      .then((res) => {
        if (!cancelled) setPeople(res.users);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  if (people.length === 0) return null;
  return (
    <>
      <h2 className="list-section">Кому написать</h2>
      <ul className="dialogs">
        {people.map((p) => (
          <li key={p.id}>
            <Link className="dialog" to={`/messages/${p.username}`}>
              <Monogram username={p.username} displayName={p.displayName} avatarUrl={p.avatarUrl} />
              <span className="dialog-body">
                <span className="dialog-head">
                  <span className="dialog-name">{p.displayName}</span>
                </span>
                <span className="dialog-foot">
                  <span className="dialog-last">{reasonOf(p)}</span>
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
