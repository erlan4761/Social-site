import { useState } from 'react';
import { api, ApiError, type DatingProfile, type DatingSettings as Settings } from '../../api';
import { ADULT, AGE_MAX } from '../../dating';

/** Кого показывать и кому показывать меня; пауза и удаление анкеты. */
export function DatingSettings({ profile, onChange, onDeleted }: {
  profile: DatingProfile; onChange: (p: DatingProfile) => void; onDeleted: () => void;
}) {
  const [ages, setAges] = useState({ ageMin: String(profile.ageMin), ageMax: String(profile.ageMax) });
  const [error, setError] = useState<string | null>(null);

  async function save(patch: Partial<Settings>) {
    setError(null);
    try {
      onChange((await api.saveDatingSettings(patch)).profile);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Не удалось сохранить');
    }
  }

  async function remove() {
    if (!window.confirm('Удалить анкету? Вместе с ней уйдут фото, симпатии и совпадения. Переписки останутся.')) return;
    try {
      await api.deleteDating();
      onDeleted();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Не удалось удалить');
    }
  }

  const age = (key: 'ageMin' | 'ageMax', label: string) => (
    <label>
      {label}
      <input
        type="number"
        inputMode="numeric"
        min={ADULT}
        max={AGE_MAX}
        value={ages[key]}
        onChange={(e) => setAges((prev) => ({ ...prev, [key]: e.target.value }))}
        onBlur={() => {
          const value = Number(ages[key]);
          if (value !== profile[key]) void save({ [key]: value });
        }}
      />
    </label>
  );

  const toggle = (key: 'sameCity' | 'hideKnown' | 'paused', label: string, hint: string) => (
    <label className="choice">
      <input type="checkbox" checked={profile[key]} onChange={(e) => void save({ [key]: e.target.checked })} />
      <span>
        <strong>{label}</strong>
        <span className="choice-hint">{hint}</span>
      </span>
    </label>
  );

  return (
    <div className="dating-settings">
      <div className="dating-ages" role="group" aria-label="Возраст">
        Возраст {age('ageMin', 'от')} {age('ageMax', 'до')}
      </div>
      {toggle('sameCity', 'Только мой город', 'Видите людей из своего города, и только они видят вас')}
      {toggle('hideKnown', 'Скрыть от знакомых', 'Анкету не увидят те, на кого вы подписаны и кто подписан на вас')}
      {toggle('paused', 'Пауза', 'Анкету никто не видит, совпадения и переписки остаются')}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button className="act-danger" type="button" onClick={() => void remove()}>
        Удалить анкету
      </button>
    </div>
  );
}
