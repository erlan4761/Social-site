import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent, ReactNode } from 'react';
import { api, ApiError, type DatingCard, type DatingProfile } from '../../api';
import { useSession } from '../../session';
import { Icon } from '../Icon';
import { ReportDialog } from '../ReportDialog';
import { MatchDialog } from './MatchDialog';
import { PersonCard } from './PersonCard';

/** Насколько увести карточку, чтобы взмах стал ответом. */
const SWIPE_PX = 90;
/** Осталось столько — пора докачивать. */
const REFILL_AT = 3;

type Props = {
  me: DatingProfile;
  load: () => Promise<{ people: DatingCard[] }>;
  empty: ReactNode;
  /** Ответили на анкету — вкладкам пора обновить числа. */
  onVote?: () => void;
};

/** Стопка анкет: по одной, «нет» или «нравится», пропущенного можно вернуть. */
export function Deck({ me, load, empty, onVote }: Props) {
  const { refreshBadges } = useSession();
  const [people, setPeople] = useState<DatingCard[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [skipped, setSkipped] = useState(false);
  const [match, setMatch] = useState<(DatingCard & { username: string }) | null>(null);
  const [reporting, setReporting] = useState<DatingCard | null>(null);
  const [drag, setDrag] = useState(0);
  const start = useRef<{ x: number; y: number } | null>(null);
  const answered = useRef(new Set<number>());
  const more = useRef(true);
  // Ответы уходят по одному: «вернуть» обязано застать на сервере последний пропуск.
  const line = useRef<Promise<unknown>>(Promise.resolve());

  const refill = useCallback(async () => {
    const res = await load();
    setPeople((prev) => {
      const shown = prev ?? [];
      const fresh = res.people.filter((p) => !answered.current.has(p.id) && !shown.some((x) => x.id === p.id));
      more.current = fresh.length > 0;
      return [...shown, ...fresh];
    });
  }, [load]);

  const fetchMore = useCallback(() => {
    line.current = line.current.then(refill).catch((err) => {
      more.current = false;
      setPeople((prev) => prev ?? []);
      setError(err instanceof ApiError ? err.message : 'Не удалось загрузить анкеты');
    });
  }, [refill]);

  useEffect(fetchMore, [fetchMore]);

  function answer(person: DatingCard, like: boolean) {
    const left = (people ?? []).filter((p) => p.id !== person.id);
    answered.current.add(person.id);
    setPeople(left);
    setSkipped(!like);
    setDrag(0);
    setError(null);
    line.current = line.current
      .then(() => api.datingVote(person.id, like))
      .then((res) => {
        if (res.match) setMatch(res.match);
        refreshBadges();
        onVote?.();
      })
      .catch((err) => {
        // Ответ не дошёл — анкета возвращается, а не пропадает молча.
        answered.current.delete(person.id);
        setPeople((prev) => [person, ...(prev ?? [])]);
        setSkipped(false);
        setError(err instanceof ApiError ? err.message : 'Не получилось. Попробуйте ещё раз.');
      });
    if (left.length < REFILL_AT && more.current) fetchMore();
  }

  function undo() {
    setSkipped(false);
    line.current = line.current
      .then(() => api.undoDatingVote())
      .then(({ person }) => {
        if (!person) return;
        answered.current.delete(person.id);
        setPeople((prev) => [person, ...(prev ?? []).filter((p) => p.id !== person.id)]);
        onVote?.();
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Не удалось вернуть'));
  }

  const person = people?.[0];

  function onDown(e: PointerEvent) {
    if (e.pointerType === 'mouse') return; // мышью удобнее кнопки, а выделять текст не мешаем
    start.current = { x: e.clientX, y: e.clientY };
  }
  function onMove(e: PointerEvent) {
    if (start.current) setDrag(e.clientX - start.current.x);
  }
  function onUp() {
    if (!start.current) return;
    start.current = null;
    if (person && Math.abs(drag) > SWIPE_PX) answer(person, drag > 0);
    else setDrag(0);
  }

  return (
    <section className="dating-deck" aria-label="Анкеты">
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {people === null ? (
        <p className="empty flush">Загружаю…</p>
      ) : person ? (
        <div
          key={person.id}
          className={drag ? 'dating-top dragging' : 'dating-top'}
          style={drag ? { transform: `translateX(${drag}px) rotate(${drag / 40}deg)` } : undefined}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={() => {
            start.current = null;
            setDrag(0);
          }}
        >
          <PersonCard
            person={person}
            common={me.interests}
            corner={
              <button className="dating-report" type="button" aria-label="Пожаловаться на анкету" title="Пожаловаться" onClick={() => setReporting(person)}>
                <Icon name="flag" size={18} />
              </button>
            }
          />
          {Math.abs(drag) > 24 && <span className={drag > 0 ? 'dating-stamp yes' : 'dating-stamp no'}>{drag > 0 ? 'Нравится' : 'Нет'}</span>}
        </div>
      ) : (
        <div className="empty flush">{empty}</div>
      )}

      {(person || skipped) && (
        <div className={person ? 'dating-buttons' : 'dating-buttons alone'}>
          <button className="dating-btn small" type="button" aria-label="Вернуть пропущенного" title="Вернуть" disabled={!skipped} onClick={undo}>
            <Icon name="undo" size={22} />
          </button>
          {person && (
            <>
              <button className="dating-btn" type="button" aria-label="Пропустить" title="Пропустить" onClick={() => answer(person, false)}>
                <Icon name="close" size={28} />
              </button>
              <button className="dating-btn like" type="button" aria-label="Нравится" title="Нравится" onClick={() => answer(person, true)}>
                <Icon name="heart" size={30} />
              </button>
            </>
          )}
        </div>
      )}

      {match && <MatchDialog me={me} match={match} onClose={() => setMatch(null)} />}
      {reporting && (
        <ReportDialog
          targetType="dating"
          targetId={reporting.id}
          subject={`Анкета: ${reporting.name}, ${reporting.age}`}
          onSent={() => answer(reporting, false)}
          onClose={() => setReporting(null)}
        />
      )}
    </section>
  );
}
