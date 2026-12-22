import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate, NavLink, useParams } from 'react-router-dom';
import { api, ApiError, type DatingProfile } from '../api';
import { Deck } from '../components/dating/Deck';
import { DatingForm } from '../components/dating/DatingForm';
import { DatingMatches } from '../components/dating/DatingMatches';
import { DatingPhotos } from '../components/dating/DatingPhotos';
import { DatingSettings } from '../components/dating/DatingSettings';
import { usePageTitle } from '../pageTitle';
import { useSession } from '../session';

const TABS = ['likes', 'matches', 'me'];
const people = () => api.datingPeople();
const likes = () => api.datingLikes();

/**
 * Знакомства. Анкета отдельна от профиля: до взаимной симпатии другой человек
 * не видит ни логина, ни страницы в соцсети.
 */
export function Dating() {
  usePageTitle('Знакомства');
  const { tab } = useParams();
  const { user, refreshBadges } = useSession();
  const [profile, setProfile] = useState<DatingProfile | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [counts, setCounts] = useState({ likes: 0, matches: 0 });

  useEffect(() => {
    api
      .datingMe()
      .then((res) => setProfile(res.profile))
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Не удалось открыть знакомства'));
  }, []);

  const has = Boolean(profile);
  const count = useCallback(() => {
    if (!has) return;
    Promise.all([api.datingLikes(), api.datingMatches()])
      .then(([l, m]) => setCounts({ likes: l.people.length, matches: m.matches.filter((x) => x.isNew).length }))
      .catch(() => undefined); // числа на вкладках — подсказка, без них экран работает
  }, [has]);
  useEffect(count, [count]);

  // Шаг сменился (анкета, фото, подбор) или вкладка другая — начинаем с верха, а не с середины.
  const step = profile ? `${profile.photos.length > 0} ${tab ?? ''}` : '';
  useEffect(() => {
    document.scrollingElement?.scrollTo?.(0, 0);
  }, [step]);

  if (tab && !TABS.includes(tab)) return <Navigate to="/dating" replace />;
  if (error) return <p className="error">{error}</p>;
  if (profile === undefined || !user) return <p className="empty flush">Загружаю…</p>;

  if (!profile) {
    return (
      <>
        <h1 className="page-title">Знакомства</h1>
        <p className="dating-lede">
          Здесь у вас отдельная анкета. Профиль Duet и логин человек увидит, только если вы понравитесь друг другу. Раздел для тех, кому есть 18.
        </p>
        <DatingForm profile={null} name={user.displayName} onSaved={setProfile} />
      </>
    );
  }

  if (profile.photos.length === 0 && tab !== 'me') {
    return (
      <>
        <h1 className="page-title">Добавьте фото</h1>
        <p className="dating-lede">Без фото анкету не показываем, и других анкет тоже не видно. Лучше всего то, где хорошо видно лицо.</p>
        <DatingPhotos profile={profile} onChange={setProfile} />
        <Link to="/dating/me">Изменить анкету</Link>
      </>
    );
  }

  const link = (to: string, label: string, badge = 0) => (
    <NavLink to={to} end className="feed-tab">
      {label}
      {badge > 0 && <span className="badge">{badge}</span>}
    </NavLink>
  );

  return (
    <>
      <h1 className="page-title">Знакомства</h1>
      <nav className="feed-tabs dating-tabs" aria-label="Разделы знакомств">
        {link('/dating', 'Смотреть')}
        {link('/dating/likes', 'Симпатии', counts.likes)}
        {link('/dating/matches', 'Совпадения', counts.matches)}
        {link('/dating/me', 'Анкета')}
      </nav>

      {tab === 'me' ? (
        <div className="dating-me">
          <h2>Фото</h2>
          <DatingPhotos profile={profile} onChange={setProfile} />
          <h2>О вас</h2>
          <DatingForm profile={profile} name={profile.name} onSaved={setProfile} />
          <h2>Кто кого видит</h2>
          <DatingSettings
            profile={profile}
            onChange={setProfile}
            onDeleted={() => {
              setProfile(null);
              refreshBadges();
            }}
          />
        </div>
      ) : tab === 'matches' ? (
        <DatingMatches onChange={count} />
      ) : profile.paused ? (
        <div className="empty flush">
          <strong>Анкета на паузе.</strong>
          Вас никто не видит, и смотреть других пока нельзя.
          <button className="btn empty-action" type="button" onClick={() => void api.saveDatingSettings({ paused: false }).then((r) => setProfile(r.profile)).catch(() => undefined)}>
            Снять с паузы
          </button>
        </div>
      ) : tab === 'likes' ? (
        <Deck
          key="likes"
          me={profile}
          load={likes}
          onVote={count}
          empty={
            <>
              <strong>Новых симпатий нет.</strong>
              Здесь появятся люди, которым вы понравились.
            </>
          }
        />
      ) : (
        <Deck
          key="people"
          me={profile}
          load={people}
          onVote={count}
          empty={
            <>
              <strong>Анкеты закончились.</strong>
              Загляните позже или расширьте возраст и город. <Link to="/dating/me">Настроить подбор</Link>
            </>
          }
        />
      )}
    </>
  );
}
