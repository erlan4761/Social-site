import { useState } from 'react';
import type { ReactNode } from 'react';
import type { DatingCard } from '../../api';
import { ageLabel, GOALS } from '../../dating';
import { Icon } from '../Icon';

/**
 * Анкета: фото, под ним — слова. Листать фото можно кнопками по краям снимка:
 * левая половина — назад, правая — дальше, как в историях.
 */
export function PersonCard({ person, common = [], corner }: { person: DatingCard; common?: string[]; corner?: ReactNode }) {
  const [at, setAt] = useState(0);
  const count = person.photos.length;
  const photo = person.photos[Math.min(at, count - 1)];

  return (
    <article className="dating-card" aria-label={`${person.name}, ${ageLabel(person.age)}`}>
      <div className="dating-photo">
        {photo && <img src={photo.url} alt={`${person.name}, фото ${at + 1} из ${count}`} draggable={false} />}
        {count > 1 && (
          <>
            <div className="dating-dots" aria-hidden="true">
              {person.photos.map((p, i) => (
                <span key={p.id} className={i === at ? 'on' : undefined} />
              ))}
            </div>
            <button className="dating-turn prev" type="button" aria-label="Предыдущее фото" disabled={at === 0} onClick={() => setAt(at - 1)} />
            <button className="dating-turn next" type="button" aria-label="Следующее фото" disabled={at === count - 1} onClick={() => setAt(at + 1)} />
          </>
        )}
        {corner && <div className="dating-corner">{corner}</div>}
        <div className="dating-name">
          <h2>
            {person.name}, {person.age}
          </h2>
          <p>{person.city}</p>
        </div>
      </div>
      <div className="dating-words">
        <p className="dating-goal">
          <Icon name="heart" size={16} />
          {GOALS[person.goal]}
        </p>
        {person.about && <p className="dating-about">{person.about}</p>}
        {person.interests.length > 0 && (
          <ul className="dating-tags" aria-label="Интересы">
            {person.interests.map((x) => (
              <li key={x} className={common.includes(x) ? 'on' : undefined}>
                {x}
                {common.includes(x) && <span className="sr-only"> (общий интерес)</span>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </article>
  );
}
