import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, ApiError, type DatingMatch } from '../../api';
import { useSession } from '../../session';
import { timeAgo } from '../../time';
import { Icon } from '../Icon';
import { PopupMenu } from '../PostShare';
import { ReportDialog } from '../ReportDialog';

/** Совпадения: написать, открыть профиль, пожаловаться, разорвать. */
export function DatingMatches({ onChange }: { onChange: () => void }) {
  const { refreshBadges } = useSession();
  const [matches, setMatches] = useState<DatingMatch[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ at: { x: number; y: number }; match: DatingMatch } | null>(null);
  const [reporting, setReporting] = useState<DatingMatch | null>(null);

  useEffect(() => {
    let gone = false;
    api
      .datingMatches()
      .then((res) => {
        if (gone) return;
        setMatches(res.matches);
        if (res.matches.some((m) => m.isNew)) {
          void api.seeDatingMatches().then(() => {
            refreshBadges();
            onChange();
          }).catch(() => undefined);
        }
      })
      .catch((err) => !gone && setError(err instanceof ApiError ? err.message : 'Не удалось загрузить совпадения'));
    return () => {
      gone = true;
    };
  }, [refreshBadges, onChange]);

  async function end(match: DatingMatch) {
    setMenu(null);
    if (!window.confirm(`${match.name}: разорвать совпадение? Анкеты друг друга вы больше не увидите.`)) return;
    try {
      await api.endDatingMatch(match.matchId);
      setMatches((prev) => prev?.filter((m) => m !== match) ?? null);
      onChange();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Не получилось');
    }
  }

  return (
    <>
      {error && <p className="error">{error}</p>}
      {matches === null ? (
        !error && <p className="empty flush">Загружаю…</p>
      ) : matches.length === 0 ? (
        <p className="empty flush">
          <strong>Совпадений пока нет.</strong>
          Когда симпатия окажется взаимной, человек появится здесь.
        </p>
      ) : (
        <>
          <ul className="dating-matches">
            {matches.map((m) => (
              <li key={m.matchId}>
                {m.photos[0] ? <img src={m.photos[0].url} alt="" loading="lazy" /> : <span className="dating-nophoto" />}
                <span className="dating-who">
                  <strong>
                    {m.name}, {m.age}
                    {m.isNew && <span className="badge">новое</span>}
                  </strong>
                  <span>
                    {m.city}, {timeAgo(m.matchedAt)}
                  </span>
                </span>
                <Link className="btn small" to={`/messages/${m.username}`}>
                  Написать
                </Link>
                <button
                  className="icon-btn"
                  type="button"
                  aria-haspopup="menu"
                  aria-label={`Действия: ${m.name}`}
                  onClick={(e) => {
                    const r = e.currentTarget.getBoundingClientRect();
                    setMenu({ at: { x: r.left, y: r.bottom + 4 }, match: m });
                  }}
                >
                  <Icon name="more" />
                </button>
              </li>
            ))}
          </ul>
          <p className="settings-note">Первую встречу назначайте в людном месте и не переводите деньги тем, кого не видели.</p>
        </>
      )}

      {menu && (
        <PopupMenu at={menu.at} label="Действия с совпадением" onClose={() => setMenu(null)}>
          <Link className="msg-menu-item" role="menuitem" to={`/u/${menu.match.username}`}>
            <Icon name="user" size={18} />
            Профиль в Duet
          </Link>
          <button
            className="msg-menu-item"
            type="button"
            role="menuitem"
            onClick={() => {
              setReporting(menu.match);
              setMenu(null);
            }}
          >
            <Icon name="flag" size={18} />
            Пожаловаться
          </button>
          <button className="msg-menu-item danger" type="button" role="menuitem" onClick={() => void end(menu.match)}>
            <Icon name="close" size={18} />
            Разорвать совпадение
          </button>
        </PopupMenu>
      )}
      {reporting && (
        <ReportDialog targetType="dating" targetId={reporting.id} subject={`Анкета: ${reporting.name}, ${reporting.age}`} onClose={() => setReporting(null)} />
      )}
    </>
  );
}
