import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { api, ApiError, type User } from '../api';
import { LegalLinks } from '../components/LegalLinks';
import { QrCode } from '../components/QrCode';
import { EMPTY_PHONE, PhoneField } from '../components/PhoneField';
import { formatPhone, toE164 } from '../phone';
import { usePageTitle } from '../pageTitle';
import { useSession } from '../session';

/**
 * Вход и регистрация — одним путём: почта или номер → код → дальше либо сразу
 * внутрь, либо пароль (двухэтапная проверка), либо логин и имя для нового
 * адреса. Отдельной «регистрации» нет: новый адрес и есть она. Почта — первой:
 * она есть у всех и работает без платных SMS.
 *
 * Старые аккаунты, созданные до входа по номеру, входят и по логину с паролем —
 * это отдельная ссылка под формой.
 */

/** Куда пришёл код: шаги после него одни и те же, отличаются слова и адрес API. */
type Target = { via: 'email' | 'phone'; address: string };

type Step =
  | { kind: 'start'; via: Target['via'] }
  | { kind: 'code'; to: Target; resendAt: number; demoCode?: string }
  | { kind: 'signup'; to: Target; ticket: string }
  | { kind: 'password'; to: Target; ticket: string }
  | { kind: 'legacy' }
  | { kind: 'qr' }
  | { kind: 'two-factor'; ticket: string };

/** Куда вернуть после входа: только путь этого же сайта, не чужой адрес. */
function backTo(state: unknown) {
  const from = (state as { from?: unknown } | null)?.from;
  return typeof from === 'string' && from.startsWith('/') && !from.startsWith('//') ? from : '/';
}

const shown = (to: Target) => (to.via === 'phone' ? formatPhone(to.address) : to.address);

/** Попросить код на адрес — одинаково при первом запросе и при повторе. */
async function requestCode({ via, address }: Target) {
  if (via === 'email') {
    const res = await api.emailStart(address);
    return { to: { via, address: res.email }, resendIn: res.resendIn, demoCode: res.demoCode };
  }
  const res = await api.phoneStart(address);
  return { to: { via, address: res.phone }, resendIn: res.resendIn, demoCode: res.demoCode };
}

type Sent = Awaited<ReturnType<typeof requestCode>>;

const errorText = (err: unknown) => (err instanceof ApiError ? err.message : 'Не получилось. Попробуйте ещё раз.');

/** Два адреса одного экрана — для маршрутов. */
export const Login = () => <Auth mode="login" />;
export const Register = () => <Auth mode="register" />;

export function Auth({ mode }: { mode: 'login' | 'register' }) {
  const { user, ready, setUser } = useSession();
  usePageTitle(mode === 'register' ? 'Регистрация' : 'Вход');
  const navigate = useNavigate();
  const target = backTo(useLocation().state);
  const [step, setStep] = useState<Step>({ kind: 'start', via: 'email' });
  // Пока сервер не ответил, предлагаем оба пути: в худшем случае он скажет
  // «не настроено» сам.
  const [methods, setMethods] = useState({ email: true, phone: true });

  useEffect(() => {
    let cancelled = false;
    api
      .authMethods()
      .then((m) => {
        if (cancelled) return;
        setMethods(m);
        if (!m.email && m.phone) setStep((s) => (s.kind === 'start' ? { kind: 'start', via: 'phone' } : s));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const start = (via?: Target['via']) => setStep({ kind: 'start', via: via ?? (methods.email ? 'email' : 'phone') });
  const other = step.kind === 'start' ? (step.via === 'email' ? 'phone' : 'email') : null;

  if (ready && user) return <Navigate to={target} replace />;

  const done = (u: User) => {
    setUser(u);
    navigate(target, { replace: true });
  };

  return (
    <div className="center">
      <div className="auth">
        <span className="wordmark">duet</span>
        {step.kind === 'start' && (
          <p className="auth-lede">
            {mode === 'register' ? 'Создайте аккаунт' : 'Войдите или создайте аккаунт'}: пришлём код{' '}
            {step.via === 'email' ? 'на почту' : 'в SMS'}, пароль придумывать не нужно.
          </p>
        )}

        {step.kind === 'start' && (
          <StartStep
            key={step.via}
            via={step.via}
            onSent={({ to, resendIn, demoCode }) => setStep({ kind: 'code', to, resendAt: Date.now() + resendIn * 1000, demoCode })}
          />
        )}
        {step.kind === 'code' && (
          <CodeStep
            step={step}
            onBack={() => start(step.to.via)}
            onResent={({ resendIn, demoCode }) => setStep({ ...step, resendAt: Date.now() + resendIn * 1000, demoCode })}
            onVerdict={(v) => {
              if (v.status === 'signed-in') done(v.user);
              else if (v.status === 'two-factor') setStep({ kind: 'two-factor', ticket: v.ticket });
              else setStep({ kind: v.status, to: step.to, ticket: v.ticket });
            }}
          />
        )}
        {step.kind === 'signup' && <SignupStep step={step} onDone={done} />}
        {step.kind === 'password' && (
          <PasswordStep
            step={step}
            onDone={done}
            onTwoFactor={(ticket) => setStep({ kind: 'two-factor', ticket })}
            onRestart={() => start(step.to.via)}
          />
        )}
        {step.kind === 'legacy' && <LegacyLogin onDone={done} onTwoFactor={(ticket) => setStep({ kind: 'two-factor', ticket })} />}
        {step.kind === 'two-factor' && <TwoFactorStep ticket={step.ticket} onDone={done} onRestart={() => start()} />}
        {step.kind === 'qr' && <QrStep onDone={done} />}

        <p className="auth-switch">
          {step.kind === 'legacy' || step.kind === 'qr' ? (
            <button className="btn link" type="button" onClick={() => start()}>
              Войти по коду
            </button>
          ) : step.kind === 'start' ? (
            <>
              {other && methods[other] && (
                <>
                  <button className="btn link" type="button" onClick={() => start(other)}>
                    {other === 'phone' ? 'Войти по номеру телефона' : 'Войти по почте'}
                  </button>
                  <br />
                </>
              )}
              Уже вошли на телефоне?{' '}
              <button className="btn link" type="button" onClick={() => setStep({ kind: 'qr' })}>
                Войти по QR-коду
              </button>
              <br />
              Есть логин и пароль?{' '}
              <button className="btn link" type="button" onClick={() => setStep({ kind: 'legacy' })}>
                Войти по логину и паролю
              </button>
            </>
          ) : null}
        </p>
        {step.kind === 'start' && <LegalLinks />}
      </div>
    </div>
  );
}

/* ─ Почта или номер ──────────────────────────────────────────────────── */

function StartStep({ via, onSent }: { via: Target['via']; onSent: (sent: Sent) => void }) {
  const [phone, setPhone] = useState(EMPTY_PHONE);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      onSent(await requestCode({ via, address: via === 'email' ? email : toE164(phone.dial, phone.number) }));
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit}>
      {error && <p className="error">{error}</p>}
      {via === 'email' ? (
        <label className="field">
          <span>Почта</span>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            placeholder="name@example.com"
            maxLength={254}
            autoFocus
            required
          />
        </label>
      ) : (
        <>
          <PhoneField value={phone} onChange={setPhone} autoFocus />
          <p className="hint">Можно и целиком, с «+»: тогда код страны слева не важен.</p>
        </>
      )}
      <button className="btn block" type="submit" disabled={busy}>
        {busy ? 'Отправляю код…' : 'Получить код'}
      </button>
    </form>
  );
}

/* ─ Код ──────────────────────────────────────────────────────────────── */

type CodeProps = {
  step: Extract<Step, { kind: 'code' }>;
  onBack: () => void;
  onResent: (sent: Sent) => void;
  onVerdict: (v: Awaited<ReturnType<typeof api.phoneVerify>>) => void;
};

function CodeStep({ step, onBack, onResent, onVerdict }: CodeProps) {
  const mail = step.to.via === 'email';
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const sent = useRef(false);

  // Обратный отсчёт до «Отправить ещё раз».
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Android Chrome умеет сам подставить код из SMS (WebOTP), если в SMS
  // есть строка «@сайт #код» — её дописывает сервер. Не умеет — ничего.
  useEffect(() => {
    if (mail || !('OTPCredential' in window)) return;
    const abort = new AbortController();
    navigator.credentials
      .get({ otp: { transport: ['sms'] }, signal: abort.signal } as CredentialRequestOptions)
      .then((cred) => {
        const otp = (cred as { code?: string } | null)?.code;
        if (otp) submitCode(otp);
      })
      .catch(() => undefined);
    return () => abort.abort();
    // Слушаем один раз на шаг: код в SMS для этого номера придёт один.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function submitCode(value: string) {
    if (sent.current) return;
    sent.current = true;
    setBusy(true);
    setError(null);
    try {
      onVerdict(await (mail ? api.emailVerify : api.phoneVerify)(step.to.address, value));
    } catch (err) {
      setError(errorText(err));
      setCode('');
      setBusy(false);
      sent.current = false;
    }
  }

  async function resend() {
    setError(null);
    try {
      onResent(await requestCode(step.to));
    } catch (err) {
      setError(errorText(err));
    }
  }

  const wait = Math.max(0, Math.ceil((step.resendAt - now) / 1000));

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submitCode(code);
      }}
    >
      <p className="auth-lede">
        Код отправлен на <strong>{shown(step.to)}</strong>.{' '}
        <button className="btn link" type="button" onClick={onBack}>
          {mail ? 'Изменить почту' : 'Изменить номер'}
        </button>
      </p>
      {mail && !step.demoCode && <p className="hint">Письма нет — загляните в «Спам».</p>}
      {step.demoCode && (
        <p className="auth-demo" role="status">
          В демо коды не отправляются — вот ваш: <strong>{step.demoCode}</strong>
        </p>
      )}
      {error && <p className="error">{error}</p>}
      <label className="field">
        <span>{mail ? 'Код из письма' : 'Код из SMS'}</span>
        <input
          className="code-input"
          value={code}
          onChange={(e) => {
            const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
            setCode(digits);
            // Шесть цифр — отправляем сами, как в Телеграме.
            if (digits.length === 6) void submitCode(digits);
          }}
          autoComplete="one-time-code"
          inputMode="numeric"
          pattern="\d{6}"
          maxLength={6}
          placeholder="••••••"
          autoFocus
          required
        />
      </label>
      <button className="btn block" type="submit" disabled={busy || code.length !== 6}>
        {busy ? 'Проверяю…' : 'Продолжить'}
      </button>
      <p className="auth-switch">
        {wait > 0 ? (
          `Новый код можно запросить через ${wait} с`
        ) : (
          <button className="btn link" type="button" onClick={() => void resend()}>
            Отправить код ещё раз
          </button>
        )}
      </p>
    </form>
  );
}

/* ─ Новый адрес: логин и имя ─────────────────────────────────────────── */

function SignupStep({ step, onDone }: { step: Extract<Step, { kind: 'signup' }>; onDone: (u: User) => void }) {
  const mail = step.to.via === 'email';
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  // Не отмечено: находиться по номеру человек решает сам, а не по умолчанию.
  const [findable, setFindable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = mail
        ? await api.emailSignup(step.ticket, username, displayName || username)
        : await api.phoneSignup(step.ticket, username, displayName || username, findable);
      onDone(res.user);
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <p className="auth-lede">
        {mail ? 'Почта' : 'Номер'} <strong>{shown(step.to)}</strong> {mail ? 'подтверждена' : 'подтверждён'}. Осталось придумать, как вас называть.
      </p>
      {error && <p className="error">{error}</p>}
      <label className="field">
        <span>Имя пользователя</span>
        <input
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          autoFocus
          required
        />
      </label>
      <p className="hint">3–20 символов: латиница, цифры и _. По нему вас найдут и упомянут через @.</p>
      <label className="field">
        <span>Отображаемое имя</span>
        <input
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          placeholder="Как вас показывать в ленте"
          autoComplete="name"
          maxLength={40}
        />
      </label>
      {!mail && (
        <label className="choice">
          <input type="checkbox" checked={findable} onChange={(e) => setFindable(e.target.checked)} />
          <span>
            <strong>Находить меня по номеру</strong>
            <span className="choice-hint">Кто знает ваш номер, найдёт вас в поиске. Поменять можно в настройках.</span>
          </span>
        </label>
      )}
      <button className="btn block" type="submit" disabled={busy}>
        {busy ? 'Минуту…' : 'Создать аккаунт'}
      </button>
      {/* В новой вкладке: код уже введён, и уйти со страницы — значит начать сначала. */}
      <p className="auth-consent">
        Создавая аккаунт, вы принимаете{' '}
        <Link to="/terms" target="_blank">
          правила
        </Link>{' '}
        и{' '}
        <Link to="/privacy" target="_blank">
          политику данных
        </Link>
        .
      </p>
    </form>
  );
}

/* ─ Вход по QR-коду ──────────────────────────────────────────────────── */

const QR_POLL_MS = 2000;

/**
 * Компьютер показывает QR-код и короткий код, телефон подтверждает. Здесь —
 * ожидание: раз в две секунды спросить, не подтвердили ли. Код живёт две
 * минуты; устарел — новый по кнопке.
 */
function QrStep({ onDone }: { onDone: (u: User) => void }) {
  const [req, setReq] = useState<{ token: string; code: string; secret: string; until: number } | null>(null);
  const [expired, setExpired] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [round, setRound] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setReq(null);
    setExpired(false);
    setError(null);
    api
      .qrLoginStart()
      .then((r) => !cancelled && setReq({ ...r, until: Date.now() + r.expiresIn * 1000 }))
      .catch((err) => !cancelled && setError(errorText(err)));
    return () => {
      cancelled = true;
    };
  }, [round]);

  useEffect(() => {
    if (!req || expired) return;
    const timer = window.setInterval(() => {
      if (Date.now() > req.until) {
        setExpired(true);
        return;
      }
      api
        .qrLoginPoll(req.token, req.secret)
        .then((r) => {
          if (r.status === 'approved') onDone(r.user);
        })
        .catch((err) => {
          if (err instanceof ApiError && err.status === 410) setExpired(true);
        });
    }, QR_POLL_MS);
    return () => window.clearInterval(timer);
  }, [req, expired, onDone]);

  const url = req ? new URL(`${import.meta.env.BASE_URL}qr/${req.token}`, window.location.origin).href : '';

  return (
    <div className="qr-login">
      <p className="auth-lede">
        Откройте камеру на телефоне, где вы уже вошли в Duet, и наведите на код. Камеры нет — в настройках на
        телефоне: «Где выполнен вход» → «Подключить устройство по коду».
      </p>
      {error && <p className="error">{error}</p>}
      {req && !expired && (
        <>
          <QrCode text={url} label="QR-код для входа" />
          <p className="qr-code-text" aria-label="Код для входа">
            {req.code.slice(0, 4)}-{req.code.slice(4)}
          </p>
        </>
      )}
      {expired && (
        <>
          <p className="hint">Код устарел — он живёт две минуты.</p>
          <button className="btn block" type="button" onClick={() => setRound((n) => n + 1)}>
            Показать новый код
          </button>
        </>
      )}
    </div>
  );
}

/* ─ Двухэтапная проверка ─────────────────────────────────────────────── */

type PasswordProps = {
  step: Extract<Step, { kind: 'password' }>;
  onDone: (u: User) => void;
  onTwoFactor: (ticket: string) => void;
  onRestart: () => void;
};

function PasswordStep({ step, onDone, onTwoFactor, onRestart }: PasswordProps) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await (step.to.via === 'email' ? api.emailPassword : api.phonePassword)(step.ticket, password);
      if (res.status === 'two-factor') onTwoFactor(res.ticket);
      else onDone(res.user);
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <p className="auth-lede">
        Аккаунт защищён паролем — это вторая ступень после кода для <strong>{shown(step.to)}</strong>.
      </p>
      {error && (
        <p className="error">
          {error}{' '}
          {/Вход устарел/.test(error) && (
            <button className="btn link" type="button" onClick={onRestart}>
              Начать заново
            </button>
          )}
        </p>
      )}
      <label className="field">
        <span>Пароль</span>
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" autoFocus required />
      </label>
      <button className="btn block" type="submit" disabled={busy}>
        {busy ? 'Проверяю…' : 'Войти'}
      </button>
    </form>
  );
}

/* ─ Код из приложения ────────────────────────────────────────────────── */

type TwoFactorProps = { ticket: string; onDone: (u: User) => void; onRestart: () => void };

/**
 * Третий шаг, если включён вход с кодом: шесть цифр из приложения — или
 * резервный код, если телефона под рукой нет. Шестая цифра отправляет сама.
 */
function TwoFactorStep({ ticket, onDone, onRestart }: TwoFactorProps) {
  const [backup, setBackup] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expired, setExpired] = useState(false);

  async function send(value: string) {
    setBusy(true);
    setError(null);
    try {
      onDone((await api.twoFactorLogin(ticket, value)).user);
    } catch (err) {
      setExpired(err instanceof ApiError && err.status === 410);
      setError(errorText(err));
      setCode('');
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void send(code);
      }}
    >
      <p className="auth-lede">
        {backup
          ? 'Введите один из резервных кодов, которые вы сохранили при подключении. Каждый действует один раз.'
          : 'Включён вход с кодом. Откройте приложение-аутентификатор и введите шесть цифр для Duet.'}
      </p>
      {error && (
        <p className="error">
          {error}{' '}
          {expired && (
            <button className="btn link" type="button" onClick={onRestart}>
              Начать заново
            </button>
          )}
        </p>
      )}
      <label className="field">
        <span>{backup ? 'Резервный код' : 'Код из приложения'}</span>
        <input
          key={backup ? 'backup' : 'totp'}
          className="code-input"
          value={code}
          inputMode={backup ? 'text' : 'numeric'}
          autoComplete="one-time-code"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={backup ? 9 : 6}
          disabled={expired}
          autoFocus
          required
          onChange={(e) => {
            const value = backup ? e.target.value : e.target.value.replace(/\D/g, '');
            setCode(value);
            if (!backup && value.length === 6 && !busy) void send(value);
          }}
        />
      </label>
      <button className="btn block" type="submit" disabled={busy || expired}>
        {busy ? 'Проверяю…' : 'Войти'}
      </button>
      <p className="auth-switch">
        <button
          className="btn link"
          type="button"
          onClick={() => {
            setBackup((v) => !v);
            setCode('');
            setError(null);
          }}
        >
          {backup ? 'Ввести код из приложения' : 'Нет телефона под рукой? Войти резервным кодом'}
        </button>
      </p>
    </form>
  );
}

/* ─ Старый вход по логину ────────────────────────────────────────────── */

function LegacyLogin({ onDone, onTwoFactor }: { onDone: (u: User) => void; onTwoFactor: (ticket: string) => void }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api.login({ username, password });
      if (res.status === 'two-factor') onTwoFactor(res.ticket);
      else onDone(res.user);
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <p className="auth-lede">Для аккаунтов, созданных раньше — с логином и паролем.</p>
      {error && <p className="error">{error}</p>}
      <label className="field">
        <span>Имя пользователя</span>
        <input
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          autoFocus
          required
        />
      </label>
      <label className="field">
        <span>Пароль</span>
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
      </label>
      <button className="btn block" type="submit" disabled={busy}>
        {busy ? 'Минуту…' : 'Войти'}
      </button>
      <p className="auth-switch">
        <Link to="/forgot-password">Забыли пароль?</Link>
      </p>
    </form>
  );
}
