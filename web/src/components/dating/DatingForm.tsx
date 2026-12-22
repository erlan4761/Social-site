import { useId, useState } from 'react';
import type { FormEvent } from 'react';
import { api, ApiError, type DatingForm as Form, type DatingGoal, type DatingProfile } from '../../api';
import { ABOUT_MAX, ageLabel, GOALS, INTERESTS, INTERESTS_MAX, latestBirthDate } from '../../dating';

function Choice<T extends string>({ legend, value, options, onChange }: {
  legend: string; value: T | ''; options: [T, string][]; onChange: (value: T) => void;
}) {
  const name = useId();
  return (
    <fieldset className="dating-choice">
      <legend>{legend}</legend>
      <div>
        {options.map(([key, label]) => (
          <label key={key}>
            <input type="radio" name={name} required checked={value === key} onChange={() => onChange(key)} />
            <span>{label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Анкета: одна форма и на создание, и на правку. Пол и дата рождения задаются один раз. */
export function DatingForm({ profile, name, onSaved }: { profile: DatingProfile | null; name: string; onSaved: (p: DatingProfile) => void }) {
  const [form, setForm] = useState<Omit<Form, 'gender' | 'lookingFor'> & { gender: Form['gender'] | ''; lookingFor: Form['lookingFor'] | '' }>(
    () => profile ?? { name, birthDate: '', gender: '', lookingFor: '', goal: 'unsure', city: '', about: '', interests: [] },
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const set = (patch: Partial<typeof form>) => {
    setForm((prev) => ({ ...prev, ...patch }));
    setSaved(false);
  };

  async function save(e: FormEvent) {
    e.preventDefault();
    const { name: who, birthDate, gender, lookingFor, goal, city, about, interests } = form;
    if (busy || !gender || !lookingFor) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api.saveDating({ name: who, birthDate, gender, lookingFor, goal, city, about, interests });
      setSaved(true);
      onSaved(res.profile);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Не удалось сохранить анкету');
    } finally {
      setBusy(false);
    }
  }

  const full = form.interests.length >= INTERESTS_MAX;

  return (
    <form className="dating-form" onSubmit={save}>
      <label className="field">
        <span>Имя в анкете</span>
        <input value={form.name} minLength={2} maxLength={30} required autoComplete="given-name" onChange={(e) => set({ name: e.target.value })} />
      </label>

      {profile ? (
        <p className="dating-fixed">
          {profile.gender === 'f' ? 'Женщина' : 'Мужчина'}, {ageLabel(profile.age)}. Пол и дату рождения можно сменить, только создав анкету заново.
        </p>
      ) : (
        <>
          <label className="field">
            <span>Дата рождения. Другие увидят только возраст</span>
            <input type="date" value={form.birthDate} min="1920-01-01" max={latestBirthDate()} required autoComplete="bday" onChange={(e) => set({ birthDate: e.target.value })} />
          </label>
          <Choice legend="Вы" value={form.gender} options={[['f', 'Женщина'], ['m', 'Мужчина']]} onChange={(gender) => set({ gender })} />
        </>
      )}

      <Choice legend="Кого ищете" value={form.lookingFor} options={[['f', 'Женщину'], ['m', 'Мужчину'], ['any', 'Всех']]} onChange={(lookingFor) => set({ lookingFor })} />
      <Choice legend="Зачем вы здесь" value={form.goal} options={Object.entries(GOALS) as [DatingGoal, string][]} onChange={(goal) => set({ goal })} />

      <label className="field">
        <span>Город</span>
        <input value={form.city} minLength={2} maxLength={40} required autoComplete="address-level2" onChange={(e) => set({ city: e.target.value })} />
      </label>

      <label className="field">
        <span>О себе</span>
        <textarea rows={4} value={form.about} maxLength={ABOUT_MAX} placeholder="Чем живёте и с чего начать разговор" onChange={(e) => set({ about: e.target.value })} />
      </label>

      <fieldset className="dating-choice many">
        <legend>
          Интересы, до {INTERESTS_MAX}. Выбрано: {form.interests.length}
        </legend>
        <div>
          {INTERESTS.map((x) => {
            const on = form.interests.includes(x);
            return (
              <label key={x}>
                <input
                  type="checkbox"
                  checked={on}
                  disabled={!on && full}
                  onChange={() => set({ interests: on ? form.interests.filter((i) => i !== x) : [...form.interests, x] })}
                />
                <span>{x}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="dating-save">
        <button className="btn" type="submit" disabled={busy}>
          {busy ? 'Сохраняю…' : profile ? 'Сохранить' : 'Дальше: фото'}
        </button>
        {saved && <span role="status">Сохранено</span>}
      </div>
    </form>
  );
}
