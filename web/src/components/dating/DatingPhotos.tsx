import { useRef, useState } from 'react';
import { api, ApiError, type DatingProfile } from '../../api';
import { PHOTOS_MAX } from '../../dating';
import { shrinkPhoto } from '../../shrinkPhoto';
import { Icon } from '../Icon';

/** Фото анкеты: первое — главное. */
export function DatingPhotos({ profile, onChange }: { profile: DatingProfile; onChange: (p: DatingProfile) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(work: () => Promise<{ profile: DatingProfile }>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      onChange((await work()).profile);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Не получилось. Попробуйте ещё раз.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="dating-photos">
      <ul>
        {profile.photos.map((p, i) => (
          <li key={p.id}>
            <img src={p.url} alt={i === 0 ? 'Главное фото' : `Фото ${i + 1}`} />
            {i === 0 ? (
              <span className="dating-main">Главное</span>
            ) : (
              <button className="dating-main" type="button" disabled={busy} onClick={() => void run(() => api.mainDatingPhoto(p.id))}>
                Сделать главным
              </button>
            )}
            <button className="dating-drop" type="button" aria-label={`Удалить фото ${i + 1}`} disabled={busy} onClick={() => void run(() => api.removeDatingPhoto(p.id))}>
              <Icon name="close" size={16} />
            </button>
          </li>
        ))}
        {profile.photos.length < PHOTOS_MAX && (
          <li>
            <button className="dating-add" type="button" disabled={busy} onClick={() => input.current?.click()}>
              <Icon name="plus" size={26} />
              {busy ? 'Загружаю…' : 'Добавить фото'}
            </button>
          </li>
        )}
      </ul>
      <input
        ref={input}
        className="sr-only"
        type="file"
        aria-label="Файл фото"
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void run(async () => api.addDatingPhoto(await shrinkPhoto(file, 1600)));
        }}
      />
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
