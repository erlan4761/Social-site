import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Suspense, useEffect } from 'react';
import { GuestShell } from './components/GuestShell';
import { Shell } from './components/Shell';
import { DemoBanner } from './demo/DemoBanner';
import { lazyPage } from './lazyPage';
import { Feed } from './pages/Feed';
import { PostPage } from './pages/PostPage';
import { Profile } from './pages/Profile';
import { TagPage } from './pages/TagPage';
import { SessionProvider, useSession } from './session';

/* Сразу — лента и то, что открывают по ссылке; остальное докачивается, когда
   понадобится. Мессенджер — заранее, как только браузер освободится: туда
   заходят чаще всего, и ждать на каждом первом открытии незачем. */
const messenger = () => import('./pages/messengerPages');
const Messenger = lazyPage(messenger, 'Messenger');
const MessengerEmpty = lazyPage(messenger, 'MessengerEmpty');
const ChatThread = lazyPage(messenger, 'ChatThread');
const ChannelView = lazyPage(messenger, 'ChannelView');
const ChannelComments = lazyPage(messenger, 'ChannelComments');
const Thread = lazyPage(messenger, 'Thread');

const auth = () => import('./pages/Auth');
const Login = lazyPage(auth, 'Login');
const Register = lazyPage(auth, 'Register');
const ForgotPassword = lazyPage(() => import('./pages/ForgotPassword'), 'ForgotPassword');
const ResetPassword = lazyPage(() => import('./pages/ResetPassword'), 'ResetPassword');
const Bookmarks = lazyPage(() => import('./pages/Bookmarks'), 'Bookmarks');
const Dating = lazyPage(() => import('./pages/Dating'), 'Dating');
const FollowRequests = lazyPage(() => import('./pages/FollowRequests'), 'FollowRequests');
const Join = lazyPage(() => import('./pages/Join'), 'Join');
const Moderation = lazyPage(() => import('./pages/Moderation'), 'Moderation');
const Notifications = lazyPage(() => import('./pages/Notifications'), 'Notifications');
const QrApprove = lazyPage(() => import('./pages/QrApprove'), 'QrApprove');
const Search = lazyPage(() => import('./pages/Search'), 'Search');
const legal = () => import('./pages/Legal');
const Terms = lazyPage(legal, 'Terms');
const Privacy = lazyPage(legal, 'Privacy');
const Settings = lazyPage(() => import('./pages/Settings'), 'Settings');

/** Открыто и без входа — сервер отдаёт это гостю: запись, профиль, тег; и правила с политикой. */
const OPEN = /^\/(?:(?:p|u|tag)\/[^/]+|terms|privacy)\/?$/;

/**
 * Одна развилка на все экраны, а не две оболочки в маршрутах: иначе переход из
 * ленты в профиль пересоздавал бы оболочку — и обрывал бы идущий звонок.
 */
function Gate() {
  const { user, ready } = useSession();
  const location = useLocation();
  const signedIn = user !== null;

  useEffect(() => {
    if (!signedIn) return;
    const timer = setTimeout(() => void messenger().catch(() => undefined), 2500);
    return () => clearTimeout(timer);
  }, [signedIn]);

  if (!ready) return <div className="center" />;
  if (user) return <Shell />;
  if (OPEN.test(location.pathname)) return <GuestShell />;
  // Куда шли — запоминаем: после входа ссылка-приглашение откроется, а не лента.
  return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
}

function NotFound() {
  return (
    <div className="center">
      <div className="auth">
        <span className="wordmark" style={{ fontSize: '2.5rem' }}>
          не туда
        </span>
        <p className="auth-lede">Такой страницы нет. Бывает.</p>
        <Link className="btn" to="/">
          Вернуться в ленту
        </Link>
      </div>
    </div>
  );
}

export function App() {
  return (
    <SessionProvider>
      <BrowserRouter basename={import.meta.env.BASE_URL}>
        <DemoBanner />
        <Suspense fallback={<div className="center" />}>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password/:token" element={<ResetPassword />} />

            <Route element={<Gate />}>
              <Route index element={<Feed />} />
              {/* Один сегмент, как и `u/:username`, но постоянный: конфликта нет,
                  а объявление раньше закрепляет, что «search» — это экран, а не
                  чей-то логин. */}
              <Route path="search" element={<Search />} />
              <Route path="bookmarks" element={<Bookmarks />} />
              <Route path="dating/:tab?" element={<Dating />} />
              <Route path="terms" element={<Terms />} />
              <Route path="privacy" element={<Privacy />} />
              <Route path="settings" element={<Settings />} />
              <Route path="u/:username" element={<Profile />} />
              <Route path="p/:id" element={<PostPage />} />
              <Route path="tag/:tag" element={<TagPage />} />
              <Route path="requests" element={<FollowRequests />} />
              <Route path="notifications" element={<Notifications />} />
              <Route path="join/:token" element={<Join />} />
              <Route path="moderation" element={<Moderation />} />
              <Route path="qr/:token" element={<QrApprove />} />
              {/* Мессенджер — список чатов и открытая переписка рядом, как в
                  Телеграме. Переписка вложена в него, поэтому список не
                  перерисовывается при переходе между чатами. */}
              <Route path="messages" element={<Messenger />}>
                <Route index element={<MessengerEmpty />} />
                {/* Групповой чат объявлен раньше личной переписки: путь у него
                    длиннее (`c/:id` против `:username`), и порядок закрепляет
                    это намерение в коде. Человек с логином «c» ничего не
                    ломает — его диалог живёт на `/messages/c`, это по-прежнему
                    один сегмент, а не два. */}
                <Route path="c/:id" element={<ChatThread />} />
                {/* Канал и ветка комментариев под его публикацией. Путь из двух
                    и трёх сегментов — с личной перепиской (`:username`, один
                    сегмент) не пересекается, даже у человека с логином «ch». */}
                <Route path="ch/:handle" element={<ChannelView />} />
                <Route path="ch/:handle/:postId" element={<ChannelComments />} />
                <Route path=":username" element={<Thread />} />
              </Route>
            </Route>

            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </SessionProvider>
  );
}
