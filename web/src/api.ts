import { mockApi } from './demo/mockApi';
import { shrinkPhoto } from './shrinkPhoto';

export type User = {
  id: number;
  username: string;
  displayName: string;
  bio: string;
  avatarUrl: string | null;
  createdAt: string;
  postCount?: number;
  followerCount?: number;
  followingCount?: number;
  followedByMe?: boolean;
  /** Приходят только из `GET /users/:username` для чужого профиля. */
  blockedByMe?: boolean;
  blocksMe?: boolean;
  /** Номер из `GET /users/:username` — если владелец показывает его смотрящему. */
  phone?: string | null;
  /** Только в собственном «я» (/auth/me): человек — модератор жалоб. */
  moderator?: boolean;
  /** Закрытый профиль: записи видят только одобренные подписчики. */
  private?: boolean;
  /** Обложка профиля — широкая картинка над шапкой. */
  coverUrl?: string | null;
  /** До трёх ссылок профиля — полные адреса http(s). */
  links?: string[];
  /** Из `GET /users/:username`: видит ли смотрящий записи (у закрытого — только подписчик). */
  canSeePosts?: boolean;
  /** Заявка смотрящего на подписку ждёт ответа владельца. */
  requestedByMe?: boolean;
};

export type Author = { id: number; username: string; displayName: string; avatarUrl: string | null; private?: boolean };

/** Человек в списке подписчиков или подписок — с флагом «вы подписаны». */
export type FollowEntry = Author & { bio: string; createdAt: string; followedByMe: boolean; requestedByMe?: boolean };

/** Заявка на подписку на закрытый профиль. */
export type FollowRequest = Author & { bio: string; createdAt: string; requestedAt: string };

/** «Кого почитать»: сколько ваших подписок его читают и одно имя для подписи; у гостя — 0 и null. */
export type Suggestion = FollowEntry & { followerCount: number; mutualCount: number; mutualName: string | null };

/** Человек в переписке: плюс время последнего визита для «в сети». `null` —
 *  не заходил после появления этой отметки или пара в блокировке. */
/**
 * Собеседник с временем визита. `lastSeenAt` — null, если время скрыто
 * блокировкой или настройкой; во втором случае `seenRecently` говорит,
 * заходил ли человек за последние дни («был(а) недавно»).
 */
export type Person = Author & { lastSeenAt: string | null; seenRecently?: boolean };

export type MediaKind = 'image' | 'video' | 'audio';

export type Media = {
  url: string;
  type: MediaKind;
  mime: string;
  name: string | null;
};

export type Post = {
  id: number;
  body: string;
  createdAt: string;
  /** Когда текст правили в последний раз; null — не правили. */
  editedAt?: string | null;
  likeCount: number;
  commentCount: number;
  likedByMe: boolean;
  /** Закладка смотрящего. Она приватна: автор записи о ней не узнаёт,
   *  уведомления по ней нет — этим она и отличается от отметки. */
  bookmarkedByMe: boolean;
  media: Media | null;
  /** Все снимки записи по порядку (до десяти); у записи с одним — он же, что `media`. */
  gallery?: Media[];
  /** Сколько раз записью поделились — репостами и цитатами вместе. */
  repostCount?: number;
  /** Смотрящий сделал репост этой записи. */
  repostedByMe?: boolean;
  /** Закреплена автором наверху профиля. */
  pinned?: boolean;
  /** Сколько человек видели запись — без самого автора. */
  viewCount?: number;
  /** Место в ветке своих записей; у одиночной — null. */
  thread?: PostThread | null;
  /** Чистый репост — оригинал целиком; цитата — то, что цитируют. `post: null` — оригинал удалён или скрыт. */
  shared?: SharedPost | null;
  author: Author;
};

export type SharedPost = { kind: 'repost' | 'quote'; post: Post | null };

/** Статистика своей записи — обезличенные числа и просмотры по дням. */
export type PostStats = {
  views: number;
  fromFollowers: number;
  likes: number;
  comments: number;
  reposts: number;
  quotes: number;
  bookmarks: number;
  /** Доля смотревших, кто отозвался; без просмотров — null. */
  engagement: number | null;
  byDay: { day: string; views: number }[];
};

/** Ветка: первая запись, номер этой, сколько всего, соседи. */
export type PostThread = { rootId: number; position: number; length: number; prevId: number | null; nextId: number | null };

export type Comment = {
  id: number;
  postId: number;
  body: string;
  createdAt: string;
  author: Author;
  /** Ответ на комментарий — на какой и кому; null — комментарий к самой записи. */
  replyTo?: { id: number; author: { username: string; displayName: string } } | null;
};

export type Page = { posts: Post[]; nextCursor: number | null };

/** Строка архива: `2026-09` и число записей, видимых **этому** смотрящему. */
export type ArchiveMonth = { month: string; count: number };

/** Тег: ключ (нижний регистр, «ё» → «е»), подпись как пишут авторы и число записей. */
export type TagStat = { tag: string; label: string; count: number; followedByMe?: boolean };

/** Набор реакций фиксирован — тот же список, что на сервере. */
export const REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🔥'] as const;

export type Reaction = { emoji: string; count: number; mine: boolean };

/** Цитата в ответе. `deleted` — оригинал удалён или скрыт блокировкой: для
 *  читающего это одно и то же «сообщение недоступно». */
export type Quote =
  | {
      id: number;
      author: { id: number; displayName: string };
      body: string;
      attachmentKind?: AttachmentKind | null;
      deleted?: undefined;
    }
  | { id: number; deleted: true };

export type AttachmentKind = 'image' | 'video' | 'audio' | 'voice' | 'videonote' | 'file';

/** Вложение сообщения. `url` отдаёт файл только тем, кто видит сообщение. */
export type Attachment = {
  url: string;
  kind: AttachmentKind;
  mime: string;
  name: string | null;
  size: number | null;
  /** Только у голосовых: секунды и «волна» — строка цифр 0–9, по столбику на цифру. */
  duration: number | null;
  wave: string | null;
};

/** «Без звука» — у получателя уведомление не звенит (пуш с `silent`). */
export type SendOptions = { silent?: boolean };

/** Что уходит вместе с файлом. */
export type AttachmentInput = {
  silent?: boolean;
  file: Blob;
  name?: string;
  body?: string;
  replyTo?: number | null;
  /** Код альбома: снимки с одним кодом показываются одной сеткой. */
  album?: string;
  voice?: { duration: number; wave: string };
  /** «Кружок» — видеосообщение до минуты. */
  videoNote?: { duration: number };
};

async function attachmentForm(input: AttachmentInput) {
  const form = new FormData();
  const file = await shrinkPhoto(input.file);
  // Сжатое фото могло сменить формат — тогда и имя у него новое.
  form.append('file', file, file === input.file ? (input.name ?? 'file') : (file as File).name);
  if (input.body) form.append('body', input.body);
  if (input.replyTo != null) form.append('replyTo', String(input.replyTo));
  if (input.album) form.append('album', input.album);
  if (input.silent) form.append('silent', '1');
  if (input.voice) {
    form.append('voice', '1');
    form.append('duration', String(input.voice.duration));
    form.append('wave', input.voice.wave);
  }
  if (input.videoNote) {
    form.append('videonote', '1');
    form.append('duration', String(input.videoNote.duration));
  }
  return form;
}

/** Общее у сообщений ЛС и групп: правка, пересылка, ответ, реакции, вложение. */
export type MessageExtras = {
  attachment: Attachment | null;
  /** Стикер из встроенного набора («plenka/hi») — у ЛС и групп; тогда текста нет. */
  sticker?: string | null;
  /** Альбом: сообщения с одним кодом — снимки одной отправки, показываются сеткой. */
  albumId?: string | null;
  /** Когда исчезнет по таймеру автоудаления; null — не исчезнет. */
  expiresAt?: string | null;
  editedAt: string | null;
  forwardedFrom: ForwardedFrom | null;
  replyTo: Quote | null;
  reactions: Reaction[];
};

/** Чья реакция: человек, какая и когда — для окна «Реакции» в группе. */
export type ReactionEntry = { emoji: string; at: string; user: Person };

/** Откуда пересылается сообщение. */
export type ForwardRef = { from: 'dm' | 'chat' | 'channel'; id: number };

/** Найденное внутри переписки: автор есть у ЛС и групп, у канала — нет. */
export type ConversationHit = {
  id: number;
  body: string;
  createdAt: string;
  author: { id: number; displayName: string } | null;
};

/** Закреплённое сообщение переписки — для полосы под шапкой. */
export type PinnedPreview = { id: number; body: string; attachmentKind: AttachmentKind | null };

/** Закреплённые переписки (до двадцати, свежие сверху) и первое из них. */
export type PinsPayload = { pinned: PinnedPreview | null; pins: PinnedPreview[] };

/** Откуда пересланное: от человека или из канала — подпись ведёт туда. */
export type ForwardedFrom =
  | { kind: 'user'; username: string; displayName: string }
  | { kind: 'channel'; handle: string; title: string };

/* ─ Каналы ─────────────────────────────────────────────────────────────── */

export type Channel = {
  id: number;
  handle: string;
  title: string;
  description: string;
  createdAt: string;
  owner: Author | null;
  iAmOwner: boolean;
  subscribed: boolean;
  subscriberCount: number;
  /** Таймер автоудаления новых публикаций, секунды; 0 — выключен. */
  autoDelete: number;
};

/** Вариант опроса. `votes` — null, пока результаты скрыты: смотрящий ещё
 *  не голосовал, опрос открыт и создал его не он. `voters` — только в открытом. */
export type PollOption = { id: number; text: string; votes: number | null; voters: Author[] };

/** Опрос при сообщении группы или публикации канала. Вопрос — текст сообщения. */
export type Poll = {
  id: number;
  multiple: boolean;
  anonymous: boolean;
  closed: boolean;
  /** Сколько людей проголосовало — не голосов. */
  total: number;
  myVotes: number[];
  canClose: boolean;
  options: PollOption[];
  /** Викторина: один правильный ответ; он и пояснение — после ответа (автору — сразу). */
  quiz?: boolean;
  correctOptionId?: number | null;
  explanation?: string | null;
};

/** Отложенное сообщение: ждёт sendAt и уходит само. Только текст. */
export type ScheduledKind = 'dm' | 'chat' | 'channel';
export type Scheduled = { id: number; kind: ScheduledKind; body: string; sendAt: string; createdAt: string };

/** Отложенная запись ленты — только текст, видна только автору. */
export type ScheduledPost = { id: number; body: string; sendAt: string; createdAt: string };

export type PollInput = {
  question: string;
  options: string[];
  multiple?: boolean;
  anonymous?: boolean;
  /** Викторина: `correct` — номер правильного среди вариантов, `explanation` — до 200 символов. */
  quiz?: boolean;
  correct?: number;
  explanation?: string;
};

export type ChannelPost = {
  id: number;
  channelId: number;
  body: string;
  createdAt: string;
  editedAt: string | null;
  views: number;
  commentCount: number;
  attachment: Attachment | null;
  reactions: Reaction[];
  poll?: Poll | null;
  expiresAt?: string | null;
  /** Альбом: публикации с одним кодом — снимки одной отправки, одной сеткой. */
  albumId?: string | null;
};

export type ChannelSummary = Channel & ChatPrefs & WithDraft & { unread: number; lastPost: ChannelPost | null };

export type ChannelComment = { id: number; body: string; createdAt: string; author: Author };

/** Куда: в личную переписку по имени или в групповой чат по id. */
export type ForwardTarget = { kind: 'dm'; username: string } | { kind: 'chat'; id: number };

/** Запись о звонке в личной переписке: от звонившего вызываемому. */
export type CallRecord = { video: boolean; outcome: 'ended' | 'missed' | 'declined'; duration: number | null };

export type Message = MessageExtras & {
  id: number;
  body: string;
  createdAt: string;
  fromId: number;
  toId: number;
  readAt: string | null;
  /** Это не сообщение, а запись о звонке. */
  call?: CallRecord | null;
};

/** Настройки чата в списке — у каждого свои: закреплён ли и приглушён ли. */
/**
 * Настройки чата в списке. `archived` — чат в архиве сейчас: он возвращается
 * из архива с новым сообщением, если не приглушён (решает сервер).
 */
export type ChatPrefs = { pinnedAt: string | null; muted: boolean; archived: boolean };
export type PrefKind = 'dm' | 'chat' | 'channel';

/** Настройки чата глазами владельца — ответ /api/prefs/:kind/:target. */
export type PrefState = { pinned: boolean; muted: boolean; archived: boolean; theme: string | null };

/** Предпросмотр ссылки. `image` — адрес на нашем сервере, а не на чужом сайте. */
export type LinkPreview = { url: string; title: string; description: string | null; siteName: string | null; image: string | null };

/** Недописанное в поле ввода — хранится на сервере и видно в списке чатов. */
export type Draft = { body: string; updatedAt: string };
export type WithDraft = { draft: Draft | null };

/** Чат в правилах папки: вид и id — собеседника, чата или канала. */
export type ChatRef = { kind: PrefKind; id: number };

/** Папка чатов: виды, добавленные и исключённые вручную, два фильтра. */
export type ChatFolder = {
  id: number;
  title: string;
  types: PrefKind[];
  include: ChatRef[];
  exclude: ChatRef[];
  excludeMuted: boolean;
  excludeRead: boolean;
};

export type FolderInput = Partial<Omit<ChatFolder, 'id'>>;

/** Кому видно время захода: всем, тем, на кого я подписан, никому. */
export type LastSeenPrivacy = 'all' | 'follows' | 'nobody';

/** Выгрузка своих данных: профиль и разделы — записи, переписки, группы, каналы… */
export type DataExport = {
  format: string;
  exportedAt: string;
  profile: { username: string; displayName: string } & Record<string, unknown>;
} & Record<string, unknown>;

/** Кто найдёт по номеру и кому номер виден — те же три ответа. По умолчанию «никто». */
export type PhonePrivacy = LastSeenPrivacy;

export type Privacy = { lastSeen: LastSeenPrivacy; phoneFind: PhonePrivacy; phoneShow: PhonePrivacy };

/** Человек, найденный по номеру: сам номер (тот, что искали) и подписка на него. */
export type PhoneMatch = Author & { phone: string; followedByMe: boolean };

export type AccountSettings = {
  email: string | null;
  /** Номер в формате E.164 или null. */
  phone: string | null;
  /** Есть ли пароль: у аккаунта по номеру — это двухэтапная проверка. */
  hasPassword: boolean;
  /** Входит ли по логину и паролю — только старые аккаунты, созданные до входа по номеру. */
  passwordLogin: boolean;
  lastSeen: LastSeenPrivacy;
  phoneFind: PhonePrivacy;
  phoneShow: PhonePrivacy;
  createdAt: string;
  /** Вход с кодом из приложения-аутентификатора; включён — сколько резервных кодов осталось. */
  twoFactor: { enabled: boolean; backupCodesLeft?: number };
  /** Сеанс, которым не пользовались столько дней, закрывается сам. */
  sessionTtlDays: number;
  /** Закрытый профиль. */
  privateProfile?: boolean;
};

/** Пароль (или код из SMS) верный, дальше — шесть цифр из приложения. */
export type TwoFactorNeeded = { status: 'two-factor'; ticket: string };

/** Код отправлен: через сколько секунд он сгорит и когда можно попросить новый. */
/** Код ушёл письмом — то же, что CodeSent, только адрес — почта. */
export type EmailCodeSent = { ok: true; email: string; expiresIn: number; resendIn: number; demoCode?: string };
export type CodeSent = { ok: true; phone: string; expiresIn: number; resendIn: number; demoCode?: string };

/** Что дальше после верного кода: войти, ввести пароль или придумать логин. */
export type PhoneVerdict =
  | { status: 'signed-in'; user: User }
  | { status: 'password'; ticket: string }
  | { status: 'signup'; ticket: string }
  | TwoFactorNeeded;

/** Открытый вход в аккаунт. Токена здесь нет и не будет — только номер. */
/** `lastUsedAt` — когда сеансом пользовались (с точностью до часа). */
export type Session = { id: number; current: boolean; createdAt: string; lastUsedAt: string; userAgent: string | null };

/** Через сколько дней без использования сеанс закрывается сам. */
export const SESSION_TTL_OPTIONS = [7, 30, 90, 180, 365] as const;

export type Conversation = ChatPrefs & WithDraft & {
  user: Person;
  unread: number;
  lastMessage: Message;
  /** Пара в блокировке: история видна, форма ответа заменяется плашкой. */
  blocked?: boolean;
};

export type NotificationKind =
  | 'like'
  | 'comment'
  /** Ответили на ваш комментарий в чужой записи. */
  | 'comment_reply'
  /** Упомянули через @ в записи или комментарии. */
  | 'post_mention'
  /** Сделали репост вашей записи. */
  | 'repost'
  /** Процитировали вашу запись; `post` — сама цитата. */
  | 'quote'
  | 'follow'
  /** Просят подписаться на закрытый профиль. */
  | 'follow_request'
  /** Владелец закрытого профиля принял вашу заявку. */
  | 'follow_accept'
  | 'message'
  | 'chat_message'
  | 'chat_invite'
  /** Упомянули через @ в группе — приходит и из приглушённого чата. */
  | 'mention'
  /** В аккаунт вошли с другого устройства. Автор события — сам человек. */
  /** Взаимная симпатия в знакомствах. */
  | 'dating_match'
  | 'new_login';

/** Обрезанный сервером кусок текста поста или комментария — 80 символов. */
export type NotificationRef = { id: number; excerpt: string };

export type Notification = {
  id: number;
  kind: NotificationKind;
  createdAt: string;
  /** null — событие ещё не прочитано. */
  readAt: string | null;
  actor: Author;
  post: NotificationRef | null;
  comment: NotificationRef | null;
  chat: { id: number; title: string } | null;
  /** Сообщение группы, где упомянули, — у события «mention». */
  message: NotificationRef | null;
  /** С какого устройства вошли — у события «new_login», например «Chrome, Windows». */
  device: string | null;
};

/** Три счётчика одним запросом — иначе оболочка опрашивала бы три эндпоинта. */
/** `dating` — ждут ответа и новые совпадения в знакомствах. */
export type Badges = { messages: number; chats: number; channels: number; notifications: number; dating?: number };

export type DatingGoal = 'relationship' | 'dating' | 'friends' | 'unsure';
export type DatingWant = 'm' | 'f' | 'any';
export type DatingPhoto = { id: number; url: string };

/** Анкета глазами другого человека: ни логина, ни даты рождения. */
export type DatingCard = {
  id: number;
  name: string;
  age: number;
  gender: 'm' | 'f';
  city: string;
  goal: DatingGoal;
  about: string;
  interests: string[];
  photos: DatingPhoto[];
};

/** Кого показывать мне и кому — меня. */
export type DatingSettings = {
  ageMin: number;
  ageMax: number;
  sameCity: boolean;
  /** Не показывать тем, с кем есть подписка в соцсети. */
  hideKnown: boolean;
  paused: boolean;
};

export type DatingProfile = DatingCard & DatingSettings & { birthDate: string; lookingFor: DatingWant };

/** Дату рождения и пол сервер принимает только при создании. */
export type DatingForm = Pick<DatingProfile, 'name' | 'birthDate' | 'gender' | 'lookingFor' | 'goal' | 'city' | 'about' | 'interests'>;

/** Совпадение: теперь известно, кто это в соцсети. */
export type DatingMatch = DatingCard & { matchId: number; username: string; matchedAt: string; isNew: boolean };

/** Список заблокированных — те же поля, что у автора поста. */
export type BlockedUser = Author;

export type ReportTargetType = 'post' | 'comment' | 'user' | 'dating';
export type ReportReason = 'spam' | 'abuse' | 'adult' | 'other';

export type ModerationAction = 'dismiss' | 'remove' | 'ban';

/** Жалобы на один предмет — как их видит модератор. `subject` null — предмета уже нет. */
export type ModerationItem = {
  targetType: ReportTargetType;
  targetId: number;
  count: number;
  reasons: Partial<Record<ReportReason, number>>;
  notes: { reporter: string; reason: ReportReason; note: string; createdAt: string }[];
  lastAt: string;
  resolution: 'dismissed' | 'removed' | 'banned' | null;
  resolvedAt: string | null;
  subject: {
    authorId: number;
    author: Author | null;
    text: string;
    createdAt: string;
    media?: string | null;
    postId?: number;
    banned: boolean;
  } | null;
};

export type BannedUser = Author & { bannedAt: string; reason: string };

/** Роль в группе: владелец, администратор, участник. */
export type ChatRole = 'owner' | 'admin' | 'member';
export type ChatMember = Person & { role: ChatRole };

/** Таймер автоудаления: выключен, сутки, неделя, месяц. */
export const AUTO_DELETE_OPTIONS = [0, 86_400, 604_800, 2_592_000] as const;

/** Ступени медленного режима, секунды; 0 — выключен. */
export const SLOW_MODE_OPTIONS = [0, 10, 30, 60, 300, 900, 3600] as const;

export type Chat = {
  id: number;
  title: string;
  ownerId: number;
  createdAt: string;
  members: ChatMember[];
  memberCount: number;
  iAmOwner: boolean;
  myRole: ChatRole;
  /** Медленный режим: одно сообщение участника в столько секунд; 0 — выключен. */
  slowMode: number;
  /** Пишут только владелец и администраторы, остальным — реакции. */
  adminsOnly: boolean;
  /** Когда смотрящему снова можно написать в медленном режиме; null — уже можно. */
  nextPostAt: string | null;
  /** Таймер автоудаления новых сообщений, секунды; 0 — выключен. */
  autoDelete: number;
  /** Код ссылки-приглашения (`/join/<код>`) или null — ссылки нет. */
  invite: string | null;
};

/** Что видно по ссылке-приглашению до вступления: название и кто внутри. */
export type InvitePreview = { id: number; title: string; memberCount: number; members: Person[] };

export type ChatMessage = MessageExtras & {
  id: number;
  chatId: number;
  body: string;
  createdAt: string;
  author: Author;
  poll?: Poll | null;
};

/** Строка списка групп — без состава участников: он приходит с открытым чатом. */
export type ChatSummary = Omit<Chat, 'members'> & ChatPrefs & WithDraft & {
  unread: number;
  /** Непрочитанные сообщения, где упомянут смотрящий, — значок «@» в списке. */
  mentions: number;
  lastMessage: ChatMessage | null;
  /** Самая дальняя отметка прочтения среди остальных участников: своё
   *  сообщение с id не больше неё кто-то уже прочитал. */
  readUpTo: number;
};

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError'; // сборка сжимает имена классов, а по нему отличают отказ от поломки
    this.status = status;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      credentials: 'same-origin',
      // FormData ставит свой Content-Type с boundary — задать его руками нельзя.
      headers: init.body && !(init.body instanceof FormData)
        ? { 'Content-Type': 'application/json' }
        : undefined,
      ...init,
    });
  } catch {
    throw new ApiError(0, 'Сервер недоступен. Проверьте, что он запущен.');
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error ?? 'Что-то пошло не так');
  return data as T;
}

const body = (payload: unknown) => JSON.stringify(payload);

const realApi = {
  me: () => request<{ user: User | null }>('/auth/me'),

  // ─ Вход по QR-коду: компьютер показывает код, телефон подтверждает ────────
  qrLoginStart: () =>
    request<{ token: string; code: string; secret: string; expiresIn: number }>('/auth/qr', { method: 'POST' }),

  qrLoginPoll: (token: string, secret: string) =>
    request<{ status: 'pending' } | { status: 'approved'; user: User }>('/auth/qr/poll', {
      method: 'POST',
      body: body({ token, secret }),
    }),

  /** Какое устройство просит войти — по token из QR или по коду. */
  qrInfo: (key: string) => request<{ device: string; expiresIn: number }>(`/auth/qr/${encodeURIComponent(key)}`),

  qrApprove: (by: { token: string } | { code: string }) =>
    request<{ ok: true; device: string }>('/auth/qr/approve', { method: 'POST', body: body(by) }),

  // ─ Вход по номеру: номер → код → (пароль | логин и имя) ────────────

  phoneStart: (phone: string) => request<CodeSent>('/auth/phone/start', { method: 'POST', body: body({ phone }) }),

  phoneVerify: (phone: string, code: string) =>
    request<PhoneVerdict>('/auth/phone/verify', { method: 'POST', body: body({ phone, code }) }),

  phonePassword: (ticket: string, password: string) =>
    request<{ status: 'signed-in'; user: User } | TwoFactorNeeded>('/auth/phone/password', { method: 'POST', body: body({ ticket, password }) }),

  // ─ То же по почте: код приходит письмом ─────────────────────────────

  /** Чем на этом сервере можно войти: письма и SMS настраиваются отдельно. */
  authMethods: () => request<{ email: boolean; phone: boolean }>('/auth/methods'),

  emailStart: (email: string) => request<EmailCodeSent>('/auth/email/start', { method: 'POST', body: body({ email }) }),

  emailVerify: (email: string, code: string) =>
    request<PhoneVerdict>('/auth/email/verify', { method: 'POST', body: body({ email, code }) }),

  emailPassword: (ticket: string, password: string) =>
    request<{ status: 'signed-in'; user: User } | TwoFactorNeeded>('/auth/email/password', { method: 'POST', body: body({ ticket, password }) }),

  emailSignup: (ticket: string, username: string, displayName: string) =>
    request<{ user: User }>('/auth/email/signup', { method: 'POST', body: body({ ticket, username, displayName }) }),

  /** Второй шаг входа — код из приложения или резервный; вошли резервным — сколько их осталось. */
  twoFactorLogin: (ticket: string, code: string) =>
    request<{ user: User; backupCodesLeft?: number }>('/auth/2fa', { method: 'POST', body: body({ ticket, code }) }),

  /** `findable` — галочка «находить меня по номеру»; без неё по номеру не найдут. */
  phoneSignup: (ticket: string, username: string, displayName: string, findable = false) =>
    request<{ user: User }>('/auth/phone/signup', { method: 'POST', body: body({ ticket, username, displayName, findable }) }),

  /** Вход по логину и паролю — только для аккаунтов, созданных до входа по номеру. */
  login: (input: { username: string; password: string }) =>
    request<{ user: User; status?: undefined } | TwoFactorNeeded>('/auth/login', { method: 'POST', body: body(input) }),

  logout: () => request<{ ok: true }>('/auth/logout', { method: 'POST' }),

  // demoLink настоящий бэкенд никогда не возвращает — письмо реально уходит
  // по почте. В демо на GitHub Pages слать некуда, поэтому мок кладёт ссылку
  // прямо в ответ, чтобы её можно было показать кликабельной: переход внутри
  // приложения не перезагружает страницу и не роняет память мока (а обычная
  // навигация по вставленной в адресную строку ссылке — роняет).
  forgotPassword: (email: string) =>
    request<{ ok: true; message: string; demoLink?: string }>('/auth/forgot-password', { method: 'POST', body: body({ email }) }),

  checkResetToken: (token: string) =>
    request<{ valid: boolean }>(`/auth/reset-password/${encodeURIComponent(token)}`),

  resetPassword: (token: string, password: string) =>
    request<{ ok: true }>('/auth/reset-password', { method: 'POST', body: body({ token, password }) }),

  /** Профиль и его закреплённая запись (null — нет или она скрыта блокировкой). */
  profile: (username: string) =>
    request<{ user: User; pinnedPost?: Post | null }>(`/users/${encodeURIComponent(username)}`),

  /** `links` — заменить ссылки профиля целиком; не прислать — оставить как были. */
  updateProfile: (input: { displayName: string; bio: string; links?: string[] }) =>
    request<{ user: User }>('/users/me', { method: 'PATCH', body: body(input) }),

  // period — `YYYY` или `YYYY-MM`; мусор сервер отвергает 400, потому что
  // период человек видит в адресе и может исправить, в отличие от курсора.
  posts: (opts: { author?: string; cursor?: number | null; feed?: 'following'; period?: string; tag?: string } = {}) => {
    const params = new URLSearchParams();
    if (opts.author) params.set('author', opts.author);
    if (opts.tag) params.set('tag', opts.tag);
    if (opts.cursor != null) params.set('cursor', String(opts.cursor));
    if (opts.feed) params.set('feed', opts.feed);
    if (opts.period) params.set('period', opts.period);
    const qs = params.toString();
    return request<Page>(`/posts${qs ? `?${qs}` : ''}`);
  },

  /** Text-only posts stay JSON; a file forces multipart. */
  /** Запись: текст и до десяти фото и видео (или одно аудио); `quoteOf` — цитата чужой записи. */
  createPost: async (text: string, media?: File | File[] | null, quoteOf?: number | null, continues?: number | null) => {
    const files = media == null ? [] : Array.isArray(media) ? media : [media];
    if (files.length === 0) {
      return request<{ post: Post }>('/posts', {
        method: 'POST',
        body: body({ body: text, ...(quoteOf ? { quoteOf } : {}), ...(continues ? { continues } : {}) }),
      });
    }
    const form = new FormData();
    form.set('body', text);
    if (quoteOf) form.set('quoteOf', String(quoteOf));
    if (continues) form.set('continues', String(continues));
    for (const file of files) form.append('media', await shrinkPhoto(file));
    return request<{ post: Post }>('/posts', { method: 'POST', body: form });
  },

  deletePost: (id: number) => request<{ ok: true }>(`/posts/${id}`, { method: 'DELETE' }),

  /** Править текст своей записи — двое суток после публикации. */
  updatePost: (id: number, text: string) =>
    request<{ post: Post }>(`/posts/${id}`, { method: 'PATCH', body: body({ body: text }) }),

  /** Статистика своей записи — только автору. */
  postStats: (id: number) => request<{ stats: PostStats }>(`/posts/${id}/stats`),

  /** Вся ветка, в которую входит запись, — от первой до последней. */
  postThread: (id: number) => request<{ posts: Post[] }>(`/posts/${id}/thread`),

  /** Записи, которые человек действительно видел на экране, — пачкой до пятидесяти. */
  recordViews: (ids: number[]) => request<{ counted: number }>('/posts/views', { method: 'POST', body: body({ ids }) }),

  /** Своя очередь отложенных записей — ближайшие сверху. */
  scheduledPosts: () => request<{ scheduled: ScheduledPost[] }>('/posts/scheduled'),

  /** Опубликовать запись позже — только текст. */
  schedulePost: (text: string, sendAt: Date) =>
    request<{ scheduled: ScheduledPost }>('/posts/scheduled', { method: 'POST', body: body({ body: text, sendAt: sendAt.toISOString() }) }),

  reschedulePost: (id: number, sendAt: Date) =>
    request<{ scheduled: ScheduledPost }>(`/posts/scheduled/${id}`, { method: 'PATCH', body: body({ sendAt: sendAt.toISOString() }) }),

  cancelScheduledPost: (id: number) => request<{ ok: true }>(`/posts/scheduled/${id}`, { method: 'DELETE' }),

  /** «Опубликовать сейчас» — запись выходит немедленно. */
  publishScheduledPost: (id: number) => request<{ post: Post }>(`/posts/scheduled/${id}/publish`, { method: 'POST' }),

  /** Закрепить свою запись наверху профиля (одна; новая заменяет прежнюю) или снять. */
  setPin: (id: number, on: boolean) =>
    request<{ pinned: boolean }>(`/posts/${id}/pin`, { method: on ? 'PUT' : 'DELETE' }),

  /** Популярные теги за неделю — до десяти. */
  trendingTags: () => request<{ tags: TagStat[] }>('/tags/trending'),

  /** Теги, за которыми следит человек, — свежие сверху. */
  followedTags: () => request<{ tags: { tag: string; label: string }[] }>('/tags/followed'),

  /** Следить за тегом: записи с ним — во вкладке «Подписки». */
  setTagFollow: (tag: string, on: boolean) =>
    request<{ followedByMe: boolean }>(`/tags/${encodeURIComponent(tag)}/follow`, { method: on ? 'PUT' : 'DELETE' }),

  /** Шапка страницы тега: подпись и сколько всего записей. */
  tagInfo: (tag: string) => request<TagStat>(`/tags/${encodeURIComponent(tag)}`),

  /** Репост — переключатель, как отметка; `postId` — оригинал (репост репоста — репост оригинала). */
  setRepost: (id: number, on: boolean) =>
    request<{ postId: number; repostCount: number; repostedByMe: boolean }>(`/posts/${id}/repost`, {
      method: on ? 'PUT' : 'DELETE',
    }),

  setLike: (id: number, liked: boolean) =>
    request<{ likeCount: number; likedByMe: boolean }>(`/posts/${id}/like`, {
      method: liked ? 'PUT' : 'DELETE',
    }),

  comments: (postId: number) =>
    request<{ comments: Comment[] }>(`/posts/${postId}/comments`),

  /** `replyTo` — комментарий этой же записи, на который отвечают. */
  addComment: (postId: number, text: string, replyTo?: number | null) =>
    request<{ comment: Comment }>(`/posts/${postId}/comments`, {
      method: 'POST',
      body: body({ body: text, replyTo: replyTo ?? undefined }),
    }),

  deleteComment: (id: number) =>
    request<{ ok: true }>(`/comments/${id}`, { method: 'DELETE' }),

  setAvatar: (file: File) => {
    const form = new FormData();
    form.set('avatar', file);
    return request<{ user: User }>('/users/me/avatar', { method: 'PUT', body: form });
  },

  removeAvatar: () => request<{ user: User }>('/users/me/avatar', { method: 'DELETE' }),

  /** Обложка профиля — картинка до 8 МБ; прежняя стирается. */
  setCover: (file: File) => {
    const form = new FormData();
    form.set('cover', file);
    return request<{ user: User }>('/users/me/cover', { method: 'PUT', body: form });
  },

  removeCover: () => request<{ user: User }>('/users/me/cover', { method: 'DELETE' }),

  conversations: () =>
    request<{ conversations: Conversation[]; unreadTotal: number }>('/messages'),

  // blocked приходит в корне ответа: история переписки остаётся видимой,
  // но форма ответа заменяется плашкой.
  thread: (username: string, cursor?: number | null) => {
    const qs = cursor != null ? `?cursor=${cursor}` : '';
    return request<{
      user: Person;
      messages: Message[];
      nextCursor: number | null;
      blocked?: boolean;
      /** Собеседник набирает сообщение прямо сейчас. */
      typing: boolean;
      pinned: PinnedPreview | null;
      /** Все закреплённые, свежие сверху; `pinned` — первое из них. */
      pins: PinnedPreview[];
      /** Общий таймер автоудаления пары, секунды; 0 — выключен. */
      autoDelete: number;
    }>(
      `/messages/${encodeURIComponent(username)}${qs}`,
    );
  },

  /** Таймер автоудаления пары — общий, ставит любой из двоих. */
  setDmAutoDelete: (username: string, seconds: number) =>
    request<{ autoDelete: number }>(`/messages/${encodeURIComponent(username)}/auto-delete`, { method: 'PUT', body: body({ seconds }) }),

  sendMessage: (username: string, text: string, replyTo?: number | null, opts: SendOptions = {}) =>
    request<{ message: Message }>(`/messages/${encodeURIComponent(username)}`, {
      method: 'POST',
      body: body({ body: text, replyTo: replyTo ?? undefined, silent: opts.silent || undefined }),
    }),

  sendAttachment: async (username: string, input: AttachmentInput) =>
    request<{ message: Message }>(`/messages/${encodeURIComponent(username)}`, {
      method: 'POST',
      body: await attachmentForm(input),
    }),

  editMessage: (username: string, id: number, text: string) =>
    request<{ message: Message }>(`/messages/${encodeURIComponent(username)}/${id}`, {
      method: 'PATCH',
      body: body({ body: text }),
    }),

  deleteMessage: (username: string, id: number) =>
    request<{ ok: true }>(`/messages/${encodeURIComponent(username)}/${id}`, { method: 'DELETE' }),

  /** `null` — снять свою реакцию. */
  searchThread: (username: string, q: string) =>
    request<{ results: ConversationHit[] }>(`/messages/${encodeURIComponent(username)}/search?q=${encodeURIComponent(q)}`),

  searchChat: (chatId: number, q: string) =>
    request<{ results: ConversationHit[] }>(`/chats/${chatId}/search?q=${encodeURIComponent(q)}`),

  searchChannel: (handle: string, q: string) =>
    request<{ results: ConversationHit[] }>(`/channels/${encodeURIComponent(handle)}/search?q=${encodeURIComponent(q)}`),

  pinMessage: (username: string, id: number) =>
    request<PinsPayload>(`/messages/${encodeURIComponent(username)}/${id}/pin`, { method: 'PUT' }),

  /** Открепить одно (`id`) или все закреплённые переписки. */
  unpinMessage: (username: string, id?: number) =>
    request<PinsPayload>(`/messages/${encodeURIComponent(username)}${id != null ? `/${id}` : ''}/pin`, { method: 'DELETE' }),

  reactMessage: (username: string, id: number, emoji: string | null) =>
    request<{ message: Message }>(`/messages/${encodeURIComponent(username)}/${id}/reaction`, {
      method: emoji ? 'PUT' : 'DELETE',
      body: emoji ? body({ emoji }) : undefined,
    }),

  typing: (username: string) =>
    request<{ ok: true }>(`/messages/${encodeURIComponent(username)}/typing`, { method: 'PUT' }),

  /** Переслать сообщение в личную переписку или в чат. `album` — общий код
   *  для снимков альбома, пересылаемого целиком: у получателя он снова сетка. */
  forward: (target: ForwardTarget, source: ForwardRef, album?: string) =>
    target.kind === 'dm'
      ? request<{ message: Message }>(`/messages/${encodeURIComponent(target.username)}`, {
          method: 'POST',
          body: body({ forward: source, album }),
        })
      : request<{ message: ChatMessage }>(`/chats/${target.id}/messages`, {
          method: 'POST',
          body: body({ forward: source, album }),
        }),

  markRead: (username: string) =>
    request<{ ok: true; unreadTotal: number }>(`/messages/${encodeURIComponent(username)}/read`, {
      method: 'PUT',
    }),

  searchUsers: (q: string) =>
    request<{ users: Author[] }>(`/users/search?q=${encodeURIComponent(q)}`),

  /** Люди по номерам (до 50): только номер целиком и только разрешившие. */
  findByPhone: (phones: string[]) =>
    request<{ users: PhoneMatch[] }>('/users/by-phone', { method: 'POST', body: body({ phones }) }),

  /** Подписчики человека — свежие сверху, по 50; `cursor` — из прошлой страницы. */
  followers: (username: string, cursor?: number | null) =>
    request<{ users: FollowEntry[]; nextCursor: number | null }>(
      `/users/${encodeURIComponent(username)}/followers${cursor != null ? `?cursor=${cursor}` : ''}`,
    ),

  /** На кого подписан человек — так же. */
  following: (username: string, cursor?: number | null) =>
    request<{ users: FollowEntry[]; nextCursor: number | null }>(
      `/users/${encodeURIComponent(username)}/following${cursor != null ? `?cursor=${cursor}` : ''}`,
    ),

  /** Заявки на подписку на свой закрытый профиль — свежие сверху. */
  followRequests: () => request<{ users: FollowRequest[] }>('/users/me/follow-requests'),

  acceptFollowRequest: (username: string) =>
    request<{ ok: true; followerCount: number }>(`/users/me/follow-requests/${encodeURIComponent(username)}/accept`, { method: 'POST' }),

  declineFollowRequest: (username: string) =>
    request<{ ok: true }>(`/users/me/follow-requests/${encodeURIComponent(username)}`, { method: 'DELETE' }),

  /** Убрать подписчика — без события. */
  removeFollower: (username: string) =>
    request<{ ok: true; followerCount: number }>(`/users/me/followers/${encodeURIComponent(username)}`, { method: 'DELETE' }),

  /** Закрыть или открыть профиль; открытие принимает все ждущие заявки. */
  setPrivateProfile: (on: boolean) =>
    request<{ privateProfile: boolean; accepted: number }>('/account/private', { method: 'PUT', body: body({ private: on }) }),

  /** Пять человек, на которых стоит подписаться, — сперва те, кого читают ваши подписки. */
  suggestions: () => request<{ users: Suggestion[] }>('/users/suggestions'),

  /** На закрытый профиль подписка — заявка: `requested: true`, `followedByMe` — false до ответа. */
  setFollow: (username: string, following: boolean) =>
    request<{ followedByMe: boolean; followerCount: number; requested?: boolean }>(
      `/users/${encodeURIComponent(username)}/follow`,
      { method: following ? 'PUT' : 'DELETE' },
    ),

  // ─ Уведомления ────────────────────────────────────────────────────────

  notifications: (cursor?: number | null) => {
    const qs = cursor != null ? `?cursor=${cursor}` : '';
    return request<{ notifications: Notification[]; nextCursor: number | null; unread: number }>(
      `/notifications${qs}`,
    );
  },

  /** Гасит все события разом — кнопка «Отметить все прочитанными». */
  readAllNotifications: () =>
    request<{ ok: true; unread: number }>('/notifications/read', { method: 'PUT' }),

  /** Гасит одно событие. Чужое и несуществующее — одинаково 404. */
  readNotification: (id: number) =>
    request<{ ok: true; unread: number }>(`/notifications/${id}/read`, { method: 'PUT' }),

  /** Три счётчика одним запросом. Требует входа: анониму отвечает 401. */
  badges: () => request<Badges>('/badges'),

  // ─ Знакомства ───────────────────────────────────────────────────────
  datingMe: () => request<{ profile: DatingProfile | null }>('/dating/me'),

  saveDating: (form: DatingForm) => request<{ profile: DatingProfile }>('/dating/me', { method: 'PUT', body: body(form) }),

  saveDatingSettings: (settings: Partial<DatingSettings>) =>
    request<{ profile: DatingProfile }>('/dating/settings', { method: 'PUT', body: body(settings) }),

  /** Анкета, фото, симпатии и совпадения; переписки остаются. */
  deleteDating: () => request<{ ok: true }>('/dating/me', { method: 'DELETE' }),

  addDatingPhoto: (file: Blob) => {
    const form = new FormData();
    form.append('photo', file);
    return request<{ profile: DatingProfile }>('/dating/photos', { method: 'POST', body: form });
  },

  removeDatingPhoto: (id: number) => request<{ profile: DatingProfile }>(`/dating/photos/${id}`, { method: 'DELETE' }),

  mainDatingPhoto: (id: number) => request<{ profile: DatingProfile }>(`/dating/photos/${id}/main`, { method: 'PUT' }),

  datingPeople: () => request<{ people: DatingCard[] }>('/dating/people'),

  datingLikes: () => request<{ people: DatingCard[] }>('/dating/likes'),

  datingVote: (id: number, like: boolean) =>
    request<{ match: (DatingCard & { username: string }) | null }>('/dating/vote', { method: 'POST', body: body({ id, like }) }),

  /** Вернуть последнего пропущенного. */
  undoDatingVote: () => request<{ person: DatingCard | null }>('/dating/vote', { method: 'DELETE' }),

  datingMatches: () => request<{ matches: DatingMatch[] }>('/dating/matches'),

  seeDatingMatches: () => request<{ ok: true }>('/dating/matches/seen', { method: 'POST' }),

  endDatingMatch: (matchId: number) => request<{ ok: true }>(`/dating/matches/${matchId}`, { method: 'DELETE' }),

  /** Один пост — уведомление о лайке или ответе должно вести на предмет разговора. */
  post: (id: number) => request<{ post: Post }>(`/posts/${id}`),

  // ─ Поиск по записям, архив и закладки ─────────────────────────────────

  /**
   * Полнотекстовый поиск по записям. Пустой и бессмысленный запрос — не
   * ошибка: сервер отвечает 200 с пустым списком, потому что «одни знаки
   * препинания» — это промежуточное состояние строки ввода, а не сбой.
   * Порядок хронологический (`id DESC`), а не по релевантности.
   */
  searchPosts: (q: string, opts: { author?: string; cursor?: number | null } = {}) => {
    const params = new URLSearchParams({ q });
    if (opts.author) params.set('author', opts.author);
    if (opts.cursor != null) params.set('cursor', String(opts.cursor));
    return request<{ posts: Post[]; nextCursor: number | null; query: string }>(
      `/search/posts?${params.toString()}`,
    );
  },

  /** Месяцы, в которых у автора есть видимые смотрящему записи, новые сверху. */
  archive: (username: string) =>
    request<{ months: ArchiveMonth[]; total: number }>(
      `/users/${encodeURIComponent(username)}/archive`,
    ),

  /** Идемпотентно: повторное сохранение не создаёт вторую закладку. */
  setBookmark: (id: number, on: boolean) =>
    request<{ bookmarkedByMe: boolean }>(`/posts/${id}/bookmark`, {
      method: on ? 'PUT' : 'DELETE',
    }),

  /**
   * Курсор здесь — id **закладки**, а не записи: список листается по времени
   * сохранения. Сохранил старую запись — она обязана оказаться сверху.
   */
  bookmarks: (cursor?: number | null) => {
    const qs = cursor != null ? `?cursor=${cursor}` : '';
    return request<Page>(`/bookmarks${qs}`);
  },

  // ─ Блокировки и жалобы ────────────────────────────────────────────────

  setBlock: (username: string, blocked: boolean) =>
    request<{ blockedByMe: boolean }>(`/users/${encodeURIComponent(username)}/block`, {
      method: blocked ? 'PUT' : 'DELETE',
    }),

  blockedUsers: () => request<{ users: BlockedUser[] }>('/users/me/blocks'),

  /** Повторная жалоба на тот же объект не создаёт вторую — приходит alreadyReported. */
  report: (input: {
    targetType: ReportTargetType;
    targetId: number;
    reason: ReportReason;
    note?: string;
  }) =>
    request<{ ok: true; alreadyReported: boolean }>('/reports', {
      method: 'POST',
      body: body(input),
    }),

  // ─ Модерация: только модераторам ──────────────────────────────────────

  moderationReports: (status: 'open' | 'resolved') =>
    request<{ reports: ModerationItem[] }>(`/moderation/reports?status=${status}`),

  resolveReport: (targetType: ReportTargetType, targetId: number, action: ModerationAction) =>
    request<{ ok: true; resolution: string; resolved: number }>('/moderation/resolve', {
      method: 'POST',
      body: body({ targetType, targetId, action }),
    }),

  bannedUsers: () => request<{ users: BannedUser[] }>('/moderation/banned'),

  unbanUser: (username: string) =>
    request<{ ok: true }>(`/moderation/banned/${encodeURIComponent(username)}`, { method: 'DELETE' }),

  // ─ Групповые чаты ─────────────────────────────────────────────────────

  chats: () => request<{ chats: ChatSummary[]; unreadTotal: number }>('/chats'),

  /** members — имена пользователей, не id: сервер ищет собеседников по имени. */
  createChat: (input: { title: string; members: string[] }) =>
    request<{ chat: Chat }>('/chats', { method: 'POST', body: body(input) }),

  chat: (id: number) => request<{ chat: Chat }>(`/chats/${id}`),

  renameChat: (id: number, title: string) =>
    request<{ chat: Chat }>(`/chats/${id}`, { method: 'PATCH', body: body({ title }) }),

  /** Настройки группы — владелец и администраторы; меняется только присланное. */
  updateChat: (id: number, patch: { slowMode?: number; adminsOnly?: boolean; autoDelete?: number }) =>
    request<{ chat: Chat }>(`/chats/${id}`, { method: 'PATCH', body: body(patch) }),

  /** Назначить или снять администратора — только владелец. */
  setChatAdmin: (id: number, username: string, admin: boolean) =>
    request<{ chat: Chat }>(`/chats/${id}/admins/${encodeURIComponent(username)}`, { method: admin ? 'PUT' : 'DELETE' }),

  deleteChat: (id: number) => request<{ ok: true }>(`/chats/${id}`, { method: 'DELETE' }),

  chatMessages: (id: number, cursor?: number | null) => {
    const qs = cursor != null ? `?cursor=${cursor}` : '';
    return request<{
      chat: Chat;
      messages: ChatMessage[];
      nextCursor: number | null;
      /** Непрочитанные упоминания меня — для кнопки «@»; только на первой странице. */
      unreadMentions?: number[];
      readUpTo: number;
      /** Кто из остальных участников набирает сообщение прямо сейчас. */
      typing: { id: number; displayName: string }[];
      pinned: PinnedPreview | null;
      /** Все закреплённые, свежие сверху; `pinned` — первое из них. */
      pins: PinnedPreview[];
    }>(
      `/chats/${id}/messages${qs}`,
    );
  },

  sendChatMessage: (id: number, text: string, replyTo?: number | null, opts: SendOptions = {}) =>
    request<{ message: ChatMessage }>(`/chats/${id}/messages`, {
      method: 'POST',
      body: body({ body: text, replyTo: replyTo ?? undefined, silent: opts.silent || undefined }),
    }),

  sendChatAttachment: async (chatId: number, input: AttachmentInput) =>
    request<{ message: ChatMessage }>(`/chats/${chatId}/messages`, {
      method: 'POST',
      body: await attachmentForm(input),
    }),

  editChatMessage: (chatId: number, id: number, text: string) =>
    request<{ message: ChatMessage }>(`/chats/${chatId}/messages/${id}`, {
      method: 'PATCH',
      body: body({ body: text }),
    }),

  deleteChatMessage: (chatId: number, id: number) =>
    request<{ ok: true }>(`/chats/${chatId}/messages/${id}`, { method: 'DELETE' }),

  pinChatMessage: (chatId: number, id: number) =>
    request<PinsPayload>(`/chats/${chatId}/messages/${id}/pin`, { method: 'PUT' }),

  unpinChatMessage: (chatId: number, id?: number) =>
    request<PinsPayload>(`/chats/${chatId}${id != null ? `/messages/${id}` : ''}/pin`, { method: 'DELETE' }),

  /** Кто поставил реакции на сообщение в группе — любому участнику, свежие сверху. */
  chatReactions: (chatId: number, id: number) =>
    request<{ reactions: ReactionEntry[] }>(`/chats/${chatId}/messages/${id}/reactions`),

  /** Кто прочитал своё сообщение в группе — только автору. */
  chatReaders: (chatId: number, id: number) =>
    request<{ read: Person[]; unread: Person[] }>(`/chats/${chatId}/messages/${id}/readers`),

  reactChatMessage: (chatId: number, id: number, emoji: string | null) =>
    request<{ message: ChatMessage }>(`/chats/${chatId}/messages/${id}/reaction`, {
      method: emoji ? 'PUT' : 'DELETE',
      body: emoji ? body({ emoji }) : undefined,
    }),

  chatTyping: (id: number) => request<{ ok: true }>(`/chats/${id}/typing`, { method: 'PUT' }),

  // ─ Каналы ───────────────────────────────────────────────────────────────

  channels: () => request<{ channels: ChannelSummary[]; unreadTotal: number }>('/channels'),

  // ─ Пуш-уведомления ────────────────────────────────────────────────────

  /** Открытый ключ VAPID сервера — нужен браузеру для подписки. */
  pushKey: () => request<{ publicKey: string }>('/push/key'),

  /** Подписка этого устройства — как её отдаёт PushSubscription.toJSON(). */
  savePushSubscription: (subscription: { endpoint: string; keys: { p256dh: string; auth: string } }) =>
    request<{ ok: true }>('/push/subscription', { method: 'PUT', body: body(subscription) }),

  deletePushSubscription: (endpoint: string) =>
    request<{ ok: true }>('/push/subscription', { method: 'DELETE', body: body({ endpoint }) }),

  // ─ Стикеры ────────────────────────────────────────────────────────────

  sendSticker: (username: string, sticker: string) =>
    request<{ message: Message }>(`/messages/${encodeURIComponent(username)}`, { method: 'POST', body: body({ sticker }) }),

  sendChatSticker: (chatId: number, sticker: string) =>
    request<{ message: ChatMessage }>(`/chats/${chatId}/messages`, { method: 'POST', body: body({ sticker }) }),

  // ─ Отложенные ──────────────────────────────────────────────────────────

  // ─ Звонки: сервер только сводит браузеры (см. calls.tsx) ─────────────────
  callConfig: () => request<{ iceServers: RTCIceServer[] }>('/calls/config'),

  startCall: (to: string, video: boolean, sdp: RTCSessionDescriptionInit) =>
    request<{ call: { id: string; video: boolean } }>('/calls', { method: 'POST', body: body({ to, video, sdp }) }),

  answerCall: (id: string, sdp: RTCSessionDescriptionInit) =>
    request<{ ok: true }>(`/calls/${encodeURIComponent(id)}/answer`, { method: 'POST', body: body({ sdp }) }),

  sendIce: (id: string, candidate: RTCIceCandidateInit) =>
    request<{ ok: true }>(`/calls/${encodeURIComponent(id)}/ice`, { method: 'POST', body: body({ candidate }) }),

  endCall: (id: string) => request<{ ok: true; reason: string }>(`/calls/${encodeURIComponent(id)}/end`, { method: 'POST' }),

  /** Предпросмотр ссылки: страницу скачивает сервер; не вышло — null. */
  linkPreview: (url: string) => request<{ preview: LinkPreview | null }>(`/link-preview?url=${encodeURIComponent(url)}`),

  /** Черновик чата: target — логин собеседника, номер группы или адрес своего канала. */
  draft: (kind: PrefKind, target: string | number) =>
    request<{ draft: Draft | null }>(`/drafts/${kind}/${encodeURIComponent(String(target))}`),

  /** Пустой текст — черновика больше нет. */
  saveDraft: (kind: PrefKind, target: string | number, text: string) =>
    request<{ draft: Draft | null }>(`/drafts/${kind}/${encodeURIComponent(String(target))}`, {
      method: 'PUT',
      body: body({ body: text }),
    }),

  /** Черновик записи ленты — один на человека. */
  postDraft: () => request<{ draft: Draft | null }>('/drafts/post'),

  /** Пустой текст — черновика записи больше нет. */
  savePostDraft: (text: string) => request<{ draft: Draft | null }>('/drafts/post', { method: 'PUT', body: body({ body: text }) }),

  /** target — логин собеседника, номер группы или адрес канала. */
  scheduled: (kind: ScheduledKind, target: string | number) =>
    request<{ scheduled: Scheduled[] }>(`/scheduled?kind=${kind}&target=${encodeURIComponent(String(target))}`),

  schedule: (kind: ScheduledKind, target: string | number, text: string, sendAt: string) =>
    request<{ scheduled: Scheduled }>('/scheduled', { method: 'POST', body: body({ kind, target, body: text, sendAt }) }),

  updateScheduled: (id: number, input: { body?: string; sendAt?: string }) =>
    request<{ scheduled: Scheduled }>(`/scheduled/${id}`, { method: 'PATCH', body: body(input) }),

  deleteScheduled: (id: number) => request<{ ok: true }>(`/scheduled/${id}`, { method: 'DELETE' }),

  sendScheduledNow: (id: number) => request<{ ok: true; messageId: number }>(`/scheduled/${id}/send`, { method: 'POST' }),

  // ─ Опросы ──────────────────────────────────────────────────────────────

  sendChatPoll: (chatId: number, poll: PollInput) =>
    request<{ message: ChatMessage }>(`/chats/${chatId}/messages`, { method: 'POST', body: body({ poll }) }),

  publishPoll: (handle: string, poll: PollInput) =>
    request<{ post: ChannelPost }>(`/channels/${encodeURIComponent(handle)}/posts`, { method: 'POST', body: body({ poll }) }),

  /** Голос целиком: все выбранные варианты; пустой список — отозвать голос. */
  votePoll: (pollId: number, options: number[]) =>
    request<{ poll: Poll }>(`/polls/${pollId}/vote`, { method: 'PUT', body: body({ options }) }),

  closePoll: (pollId: number) => request<{ poll: Poll }>(`/polls/${pollId}/close`, { method: 'PUT' }),

  // ─ Аккаунт ─────────────────────────────────────────────────────────────

  account: () => request<AccountSettings>('/account'),

  // ─ Вход с кодом из приложения (twoFactor.js) ────────────────────────

  /** Секрет и адрес для QR; пароль — если он у аккаунта есть. */
  twoFactorSetup: (password?: string) =>
    request<{ secret: string; uri: string }>('/account/2fa/setup', { method: 'POST', body: body({ password }) }),

  /** Первый код из приложения включает проверку и выдаёт резервные коды — один раз. */
  twoFactorEnable: (code: string) =>
    request<{ backupCodes: string[] }>('/account/2fa/enable', { method: 'POST', body: body({ code }) }),

  twoFactorDisable: (password: string | undefined, code: string) =>
    request<{ ok: true }>('/account/2fa/disable', { method: 'POST', body: body({ password, code }) }),

  twoFactorBackupCodes: (code: string) =>
    request<{ backupCodes: string[] }>('/account/2fa/backup-codes', { method: 'POST', body: body({ code }) }),

  /** Все свои данные одним объектом — для файла «Мои данные» (см. exportData.js). */
  exportData: () => request<DataExport>('/account/export'),

  /** Сменить логин; старый ещё `holdDays` дней закреплён за вами. */
  changeUsername: (username: string) =>
    request<{ user: User; previous: string; heldUntil: string; holdDays: number }>('/account/username', {
      method: 'PUT',
      body: body({ username }),
    }),

  /** Меняется только присланное; в ответе — все три настройки. */
  setPrivacy: (patch: Partial<Privacy>) =>
    request<Privacy>('/account/privacy', { method: 'PUT', body: body(patch) }),

  linkPhoneStart: (phone: string) => request<CodeSent>('/account/phone/start', { method: 'POST', body: body({ phone }) }),

  linkPhone: (phone: string, code: string) =>
    request<{ phone: string }>('/account/phone', { method: 'PUT', body: body({ phone, code }) }),

  unlinkPhone: () => request<{ phone: null }>('/account/phone', { method: 'DELETE' }),

  /** Выключить двухэтапную проверку — только у аккаунта по номеру. */
  removePassword: (currentPassword: string) =>
    request<{ ok: true }>('/account/password', { method: 'DELETE', body: body({ currentPassword }) }),

  /** Задать пароль впервые (текущего нет — пустая строка) или сменить по текущему. */
  changePassword: (currentPassword: string, newPassword: string) =>
    request<{ ok: true; ended: number }>('/account/password', { method: 'PUT', body: body({ currentPassword, newPassword }) }),

  sessions: () => request<{ sessions: Session[] }>('/account/sessions'),

  endSession: (id: number) => request<{ ok: true }>(`/account/sessions/${id}`, { method: 'DELETE' }),

  endOtherSessions: () => request<{ ok: true; ended: number }>('/account/sessions', { method: 'DELETE' }),

  /** «Прочитать все»: личные, группы и каналы разом — сколько чего отмечено. */
  readAll: () => request<{ ok: true; dms: number; chats: number; channels: number }>('/read-all', { method: 'POST' }),

  /** Новый срок автозавершения; давно неактивные сеансы закрываются сразу — `ended`. */
  setSessionTtl: (days: number) =>
    request<{ days: number; ended: number }>('/account/session-ttl', { method: 'PUT', body: body({ days }) }),

  /** Код на свой номер для удаления аккаунта без пароля. */
  deleteCode: () => request<Omit<CodeSent, 'phone'> & { via: 'email' | 'phone' }>('/account/delete-code', { method: 'POST' }),

  /** Удалить: паролем, а если его нет — кодом из SMS. */
  deleteAccount: (proof: { password: string } | { code: string }) =>
    request<{ ok: true }>('/account', { method: 'DELETE', body: body(proof) }),

  folders: () => request<{ folders: ChatFolder[] }>('/folders'),

  createFolder: (input: FolderInput) =>
    request<{ folder: ChatFolder }>('/folders', { method: 'POST', body: body(input) }),

  updateFolder: (id: number, input: FolderInput) =>
    request<{ folder: ChatFolder }>(`/folders/${id}`, { method: 'PATCH', body: body(input) }),

  deleteFolder: (id: number) => request<{ ok: true }>(`/folders/${id}`, { method: 'DELETE' }),

  reorderFolders: (ids: number[]) =>
    request<{ folders: ChatFolder[] }>('/folders/order', { method: 'PUT', body: body({ ids }) }),

  /** Настройки одного чата — закреплён, приглушён, в архиве, тема. */
  getPref: (kind: PrefKind, target: string | number) =>
    request<PrefState>(`/prefs/${kind}/${encodeURIComponent(String(target))}`),

  /** Закрепить чат, выключить уведомления, убрать в архив, сменить тему (`null` — «как везде»). */
  setPref: (kind: PrefKind, target: string | number, input: { pinned?: boolean; muted?: boolean; archived?: boolean; theme?: string | null }) =>
    request<PrefState>(`/prefs/${kind}/${encodeURIComponent(String(target))}`, {
      method: 'PUT',
      body: body(input),
    }),

  searchChannels: (q: string) =>
    request<{ channels: Channel[] }>(`/channels/search?q=${encodeURIComponent(q)}`),

  createChannel: (input: { title: string; handle: string; description: string }) =>
    request<{ channel: Channel }>('/channels', { method: 'POST', body: body(input) }),

  channel: (handle: string) => request<{ channel: Channel }>(`/channels/${encodeURIComponent(handle)}`),

  updateChannel: (handle: string, input: { title?: string; description?: string; autoDelete?: number }) =>
    request<{ channel: Channel }>(`/channels/${encodeURIComponent(handle)}`, { method: 'PATCH', body: body(input) }),

  deleteChannel: (handle: string) =>
    request<{ ok: true }>(`/channels/${encodeURIComponent(handle)}`, { method: 'DELETE' }),

  subscribe: (handle: string, on: boolean) =>
    request<{ channel: Channel }>(`/channels/${encodeURIComponent(handle)}/subscription`, {
      method: on ? 'PUT' : 'DELETE',
    }),

  markChannelRead: (handle: string) =>
    request<{ ok: true }>(`/channels/${encodeURIComponent(handle)}/read`, { method: 'PUT' }),

  channelPosts: (handle: string, cursor?: number | null) =>
    request<{ channel: Channel; posts: ChannelPost[]; nextCursor: number | null } & PinsPayload>(
      `/channels/${encodeURIComponent(handle)}/posts${cursor != null ? `?cursor=${cursor}` : ''}`,
    ),

  /** Публикация: текст, файл или голосовое — multipart, как в переписке. */
  publish: async (handle: string, input: { body: string } | AttachmentInput) =>
    request<{ post: ChannelPost }>(`/channels/${encodeURIComponent(handle)}/posts`, {
      method: 'POST',
      body: 'file' in input ? await attachmentForm(input) : body(input),
    }),

  editPost: (handle: string, id: number, text: string) =>
    request<{ post: ChannelPost }>(`/channels/${encodeURIComponent(handle)}/posts/${id}`, {
      method: 'PATCH',
      body: body({ body: text }),
    }),

  deleteChannelPost: (handle: string, id: number) =>
    request<{ ok: true }>(`/channels/${encodeURIComponent(handle)}/posts/${id}`, { method: 'DELETE' }),

  pinPost: (handle: string, id: number) =>
    request<PinsPayload>(`/channels/${encodeURIComponent(handle)}/posts/${id}/pin`, { method: 'PUT' }),

  unpinPost: (handle: string, id?: number) =>
    request<PinsPayload>(`/channels/${encodeURIComponent(handle)}${id != null ? `/posts/${id}` : ''}/pin`, { method: 'DELETE' }),

  reactPost: (handle: string, id: number, emoji: string | null) =>
    request<{ post: ChannelPost }>(`/channels/${encodeURIComponent(handle)}/posts/${id}/reaction`, {
      method: emoji ? 'PUT' : 'DELETE',
      body: emoji ? body({ emoji }) : undefined,
    }),

  channelComments: (handle: string, postId: number) =>
    request<{ channel: Channel; post: ChannelPost; comments: ChannelComment[]; canComment: boolean }>(
      `/channels/${encodeURIComponent(handle)}/posts/${postId}/comments`,
    ),

  addChannelComment: (handle: string, postId: number, text: string) =>
    request<{ comment: ChannelComment }>(`/channels/${encodeURIComponent(handle)}/posts/${postId}/comments`, {
      method: 'POST',
      body: body({ body: text }),
    }),

  deleteChannelComment: (handle: string, postId: number, id: number) =>
    request<{ ok: true }>(`/channels/${encodeURIComponent(handle)}/posts/${postId}/comments/${id}`, {
      method: 'DELETE',
    }),

  markChatRead: (id: number) =>
    request<{ ok: true; unread: number }>(`/chats/${id}/read`, { method: 'PUT' }),

  addChatMember: (id: number, username: string) =>
    request<{ chat: Chat }>(`/chats/${id}/members`, { method: 'POST', body: body({ username }) }),

  /** left: true — вы вышли сами, а не удалили кого-то другого. */
  /** Создать или сменить ссылку-приглашение — только владелец; прежняя перестаёт работать. */
  createInvite: (id: number) => request<{ invite: string }>(`/chats/${id}/invite`, { method: 'POST' }),

  revokeInvite: (id: number) => request<{ invite: null }>(`/chats/${id}/invite`, { method: 'DELETE' }),

  invitePreview: (token: string) =>
    request<{ chat: InvitePreview; member: boolean }>(`/chats/join/${encodeURIComponent(token)}`),

  joinByInvite: (token: string) =>
    request<{ chat: Chat }>(`/chats/join/${encodeURIComponent(token)}`, { method: 'POST' }),

  removeChatMember: (id: number, username: string) =>
    request<{ ok: true; left?: boolean }>(
      `/chats/${id}/members/${encodeURIComponent(username)}`,
      { method: 'DELETE' },
    ),
};

/**
 * Витрина на GitHub Pages ходит в подставной бэкенд в браузере: Pages раздаёт
 * только статику, настоящему серверу там взяться неоткуда. Флаг ставится
 * сборкой (`vite build --mode demo`), в обычной сборке ветка мертва и код
 * мока в бандл не попадает.
 */
export const api: typeof realApi = import.meta.env.VITE_DEMO === '1'
  ? mockApi
  : realApi;
