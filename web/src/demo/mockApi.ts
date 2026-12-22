/**
 * Подставной бэкенд для витрины на GitHub Pages.
 *
 * Pages раздаёт только статику: ни Node-процесса, ни базы, ни диска под
 * загрузки. Поэтому здесь те же методы, что у настоящего api, но всё живёт в
 * памяти вкладки и сохраняется в этом же браузере (persist.ts) — так и написано
 * в плашке, чтобы демо ничего не обещало сверх того, что делает.
 *
 * В обычную сборку этот файл не попадает: см. переключение в api.ts.
 */
import { datingApi } from './api/dating';
import { deliverDueScheduled } from './model/scheduled';
import { sweepExpired } from './model/autoDelete';
import { seed } from './seed';
import { restore, save } from './persist';
import { authApi } from './api/auth';
import { peopleApi } from './api/people';
import { postsApi, publishDuePosts } from './api/posts';
import { dmApi } from './api/dm';
import { notificationsApi } from './api/notifications';
import { chatsApi } from './api/chats';
import { channelsApi } from './api/channels';
import { scheduledApi } from './api/scheduled';
import { pollsApi } from './api/polls';
import { foldersApi } from './api/folders';
import { draftsApi } from './api/drafts';
import { moderationApi } from './api/moderation';

/**
 * Ошибка метода витрины — отклонённый промис, как у настоящего api, а не
 * исключение в момент вызова. Методы проверяют ввод через `fail()` ещё до
 * `tick()`, и без этой обёртки `api.x().catch(...)` на экране не срабатывал
 * бы вовсе: исключение вылетало раньше, чем появлялся промис, и роняло
 * страницу целиком (так было со ссылкой на несуществующий чат).
 */
export function rejectInsteadOfThrow<T extends object>(methods: T, afterCall?: () => void): T {
  const wrapped: Record<string, unknown> = {};
  for (const [name, fn] of Object.entries(methods)) {
    wrapped[name] = (...args: unknown[]) => {
      try {
        return (fn as (...a: unknown[]) => unknown)(...args);
      } catch (err) {
        return Promise.reject(err);
      } finally {
        afterCall?.();
      }
    };
  }
  return wrapped as T;
}

/** Все методы витрины — те же имена и ответы, что у настоящего api (проверяет компилятор в api.ts). */
export const mockApi = rejectInsteadOfThrow({
  ...authApi,
  ...peopleApi,
  ...postsApi,
  ...dmApi,
  ...notificationsApi,
  ...chatsApi,
  ...channelsApi,
  ...scheduledApi,
  ...pollsApi,
  ...foldersApi,
  ...draftsApi,
  ...moderationApi,
  ...datingApi,
  // Сохраняем сразу, а не только тактом: опубликовал и тут же ушёл со страницы —
  // запись не должна пропасть. Без bootDemo() (в тестах) save() ничего не делает.
}, () => void save());

/**
 * Запуск витрины — до первой отрисовки (main.tsx): сохранённое состояние или,
 * если его нет, засев. В обычной сборке не вызывается, и мок вместе с этими
 * данными выбрасывается из бандла целиком.
 */
export async function bootDemo() {
  if (!(await restore())) seed();
  void save();
  // Планировщик витрины — раз в секунду, как SCHEDULE_TICK_MS на сервере.
  // Тот же такт убирает сообщения с истёкшим автоудалением, как на сервере,
  // и сохраняет изменившееся.
  setInterval(() => {
    deliverDueScheduled();
    publishDuePosts();
    sweepExpired();
    void save();
  }, 1000);
  // Написали и сразу закрыли — такт мог не успеть.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void save();
  });
}
