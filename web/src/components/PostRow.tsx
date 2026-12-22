import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, ApiError, type Author, type Post } from '../api';
import { siteUrl } from './ShareLink';
import { useSession } from '../session';
import { highlight as markTerms } from '../highlight';
import { fullDate, plural, timeAgo } from '../time';
import { CommentThread } from './CommentThread';
import { PostText } from './PostText';
import { PostGallery } from './PostGallery';
import { QuoteCard, PopupMenu, QuoteDialog, Repeat, RepostMenu } from './PostShare';
import { Monogram } from './Monogram';
import { Icon, type IconName } from './Icon';
import { useViewTracker } from '../postViews';
import { ContinueDialog } from './ContinueDialog';
import { PostStatsDialog } from './PostStatsDialog';
import { ReportDialog } from './ReportDialog';

/** Править запись можно двое суток — как и сообщение. */
export const POST_EDIT_WINDOW_MS = 48 * 60 * 60_000;
const POST_LIMIT = 500;

type Props = {
  post: Post;
  fresh?: boolean;
  canDelete: boolean;
  /** Страница отдельного поста открывает ветку сразу: за ней туда и приходят. */
  openThread?: boolean;
  /** Термы поиска для подсветки тела записи. Задаёт только экран поиска —
   *  в остальных лентах проп не передаётся и текст рисуется как раньше. */
  highlight?: string[];
  onDelete: (id: number) => void;
  onPatch: (id: number, changes: Partial<Post>) => void;
  /** Новая запись, родившаяся из этой (цитата), — лента кладёт её наверх. Без него — ссылка «Открыть». */
  onCreated?: (post: Post) => void;
};

type CardProps = Props & {
  /** Наверху профиля: над записью — «Закреплённая запись». */
  pinnedMark?: boolean;
  /** Строка — чужой (или свой) репост: над оригиналом — «Репост: имя». */
  repostedBy?: Author;
  /** Свой репост в ленте: отмена — это удаление строки целиком. */
  onUnrepost?: () => void;
};

function Heart({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" focusable="false">
      <path
        d="M8 14S1.5 10.2 1.5 5.9A3.4 3.4 0 0 1 8 4.3a3.4 3.4 0 0 1 6.5 1.6C14.5 10.2 8 14 8 14Z"
        fill={filled ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Флажок закладки: та же манера, что у сердца — контур, заливка при включении. */
function Flag({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" focusable="false">
      <path
        d="M4 2.7h8v10.9l-4-2.9-4 2.9V2.7Z"
        fill={filled ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function PostMedia({ media }: { media: NonNullable<Post['media']> }) {
  if (media.type === 'image') {
    // object-fit: contain, не cover — в дневнике важно видеть кадр целиком,
    // а не обрезанный до квадрата фрагмент.
    return (
      <figure className="post-media">
        <img src={media.url} alt={media.name ?? ''} loading="lazy" />
      </figure>
    );
  }

  if (media.type === 'video') {
    return (
      <figure className="post-media">
        {/* preload=metadata: лента не тянет гигабайты при прокрутке */}
        <video src={media.url} controls preload="metadata" />
      </figure>
    );
  }

  return (
    <figure className="post-media audio">
      {media.name && <figcaption>{media.name}</figcaption>}
      <audio src={media.url} controls preload="metadata" />
    </figure>
  );
}

/**
 * Запись ленты. Чистый репост рисуется как оригинал с пометкой «Репост: имя»:
 * отметки, ответы и закладки — у оригинала, а не у пустой рамки репоста.
 */
export function PostRow(props: Props & { pinnedMark?: boolean }) {
  const { post, onPatch, onDelete } = props;
  const { user } = useSession();
  if (post.shared?.kind !== 'repost') return <PostCard {...props} />;
  const original = post.shared.post;
  if (!original) return null;
  return (
    <PostCard
      {...props}
      post={original}
      canDelete={false}
      repostedBy={post.author}
      onDelete={() => undefined}
      onPatch={(_, changes) => onPatch(post.id, { shared: { kind: 'repost', post: { ...original, ...changes } } })}
      onUnrepost={user?.id === post.author.id ? () => onDelete(post.id) : undefined}
    />
  );
}

function PostCard({ post, fresh, canDelete, openThread = false, highlight, onDelete, onPatch, onCreated, repostedBy, onUnrepost, pinnedMark }: CardProps) {
  const { user } = useSession();
  const [open, setOpen] = useState(openThread);
  const [likeError, setLikeError] = useState<string | null>(null);
  const [bookmarkError, setBookmarkError] = useState<string | null>(null);
  const [reporting, setReporting] = useState(false);
  /** Текст правки, пока запись редактируется; null — не редактируется. */
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  /** Меню «репост / цитировать» — где открыть; null — закрыто. */
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  /** Меню «Ещё»: правка, закрепление, ветка, удаление, жалоба. */
  const [more, setMore] = useState<{ x: number; y: number } | null>(null);
  const [quoting, setQuoting] = useState(false);
  /** id опубликованной цитаты — когда ленты, куда её положить, рядом нет. */
  const [quoted, setQuoted] = useState<number | null>(null);
  /** Что сказать после «Скопировать ссылку»; без буфера обмена — сама ссылка. */
  const [linkNote, setLinkNote] = useState<string | null>(null);
  const [shareError, setShareError] = useState<string | null>(null);
  const [pinError, setPinError] = useState<string | null>(null);
  const [continuing, setContinuing] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  // Продолжают последнюю запись своей ветки (или одиночную): ветка линейна.
  const canContinue = user?.id === post.author.id && !post.thread?.nextId;
  // Закрепить можно свою запись; репост сюда не попадает — он рисуется оригиналом.
  const canPin = user?.id === post.author.id;
  const { author } = post;
  const repostCount = post.repostCount ?? 0;
  const viewCount = post.viewCount ?? 0;
  // Просмотр засчитывается, когда запись правда побывала на экране; свои — нет.
  const row = useRef<HTMLElement>(null);
  useViewTracker(row, post.id, Boolean(user) && user?.id !== post.author.id);
  const canEdit = user?.id === author.id && Date.now() - Date.parse(post.createdAt) <= POST_EDIT_WINDOW_MS;
  const profile = `/u/${author.username}`;
  // На свою запись жаловаться некому: сервер такую жалобу и не примет.
  const canReport = Boolean(user) && user?.id !== author.id;

  /** Пункт меню «Ещё»: закрыть меню и сделать дело. */
  const item = (icon: IconName, label: string, run: () => void, title?: string, danger = false) => (
    <button
      className={danger ? 'msg-menu-item danger' : 'msg-menu-item'}
      type="button"
      role="menuitem"
      title={title}
      onClick={() => {
        setMore(null);
        run();
      }}
    >
      <Icon name={icon} size={18} />
      {label}
    </button>
  );

  async function toggleLike() {
    if (!user) return;
    const next = !post.likedByMe;

    // Optimistic: the heart answers the click, then the server confirms.
    onPatch(post.id, {
      likedByMe: next,
      likeCount: post.likeCount + (next ? 1 : -1),
    });
    setLikeError(null);

    try {
      const res = await api.setLike(post.id, next);
      onPatch(post.id, { likedByMe: res.likedByMe, likeCount: res.likeCount });
    } catch (err) {
      onPatch(post.id, { likedByMe: post.likedByMe, likeCount: post.likeCount });
      setLikeError(err instanceof ApiError ? err.message : 'Не удалось изменить лайк');
    }
  }

  /**
   * Закладка приватна: уведомления о ней нет и не будет, автор о сохранении не
   * узнаёт. Поэтому счётчика рядом с флажком тоже нет — считать нечего.
   */
  async function toggleBookmark() {
    if (!user) return;
    const next = !post.bookmarkedByMe;

    onPatch(post.id, { bookmarkedByMe: next });
    setBookmarkError(null);

    try {
      const res = await api.setBookmark(post.id, next);
      onPatch(post.id, { bookmarkedByMe: res.bookmarkedByMe });
    } catch (err) {
      onPatch(post.id, { bookmarkedByMe: post.bookmarkedByMe });
      setBookmarkError(err instanceof ApiError ? err.message : 'Не удалось изменить закладку');
    }
  }

  async function toggleRepost() {
    if (!user) return;
    const next = !post.repostedByMe;
    // Своя строка-репост: отменить — значит убрать её из ленты.
    if (!next && onUnrepost) {
      onUnrepost();
      return;
    }
    onPatch(post.id, { repostedByMe: next, repostCount: Math.max(0, repostCount + (next ? 1 : -1)) });
    setShareError(null);
    try {
      const res = await api.setRepost(post.id, next);
      onPatch(post.id, { repostedByMe: res.repostedByMe, repostCount: res.repostCount });
    } catch (err) {
      onPatch(post.id, { repostedByMe: post.repostedByMe, repostCount });
      setShareError(err instanceof ApiError ? err.message : 'Не удалось сделать репост');
    }
  }

  async function copyLink() {
    const url = siteUrl(`/p/${post.id}`);
    try {
      await navigator.clipboard.writeText(url);
      setLinkNote('Ссылка скопирована');
      setTimeout(() => setLinkNote(null), 2500);
    } catch {
      setLinkNote(url);
    }
  }

  async function togglePin() {
    const next = !post.pinned;
    onPatch(post.id, { pinned: next });
    setPinError(null);
    try {
      await api.setPin(post.id, next);
    } catch (err) {
      onPatch(post.id, { pinned: !next });
      setPinError(err instanceof ApiError ? err.message : 'Не удалось закрепить');
    }
  }

  async function saveEdit() {
    if (draft == null || saving) return;
    const text = draft.trim();
    if ((!text && !post.media) || text.length > POST_LIMIT) return;
    setSaving(true);
    setEditError(null);
    try {
      const res = await api.updatePost(post.id, text);
      onPatch(post.id, { body: res.post.body, editedAt: res.post.editedAt ?? null });
      setDraft(null);
    } catch (err) {
      setEditError(err instanceof ApiError ? err.message : 'Не удалось сохранить');
    } finally {
      setSaving(false);
    }
  }

  return (
    <article ref={row} className={fresh ? 'rail-row fresh' : 'rail-row'}>
      {pinnedMark && (
        <p className="post-reposted post-pinned">
          <Icon name="pin" size={15} />
          Закреплённая запись
        </p>
      )}
      {repostedBy && (
        <p className="post-reposted">
          <Repeat />
          {repostedBy.id === user?.id ? (
            'Ваш репост'
          ) : (
            <>
              Репост: <Link to={`/u/${repostedBy.username}`}>{repostedBy.displayName}</Link>
            </>
          )}
        </p>
      )}
      <Link className="avatar-link" to={profile} aria-label={`Профиль ${author.displayName}`}>
        <Monogram username={author.username} displayName={author.displayName} avatarUrl={author.avatarUrl} />
      </Link>

      <div>
        <header className="post-head">
          <Link className="post-name" to={profile}>
            {author.displayName}
          </Link>
          <span className="post-handle">@{author.username}</span>
          <time className="post-time" dateTime={post.createdAt} title={fullDate(post.createdAt)}>
            {timeAgo(post.createdAt)}
          </time>
          {post.editedAt && (
            <span className="post-edited" title={`Изменено ${fullDate(post.editedAt)}`}>
              изменено
            </span>
          )}
          {post.thread && (
            <Link className="post-thread" to={`/p/${post.thread.rootId}`} title="Открыть всю ветку">
              Ветка: {post.thread.position} из {post.thread.length}
            </Link>
          )}
        </header>

        {draft != null ? (
          <form
            className="post-edit"
            onSubmit={(e) => {
              e.preventDefault();
              void saveEdit();
            }}
          >
            <label className="sr-only" htmlFor={`edit-${post.id}`}>
              Текст записи
            </label>
            <textarea
              id={`edit-${post.id}`}
              value={draft}
              rows={3}
              autoFocus
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                  e.preventDefault();
                  void saveEdit();
                }
                if (e.key === 'Escape') {
                  e.preventDefault();
                  setDraft(null);
                }
              }}
            />
            <div className="post-edit-foot">
              {POST_LIMIT - draft.length <= 60 && (
                <span className={draft.length > POST_LIMIT ? 'counter over' : 'counter'}>{POST_LIMIT - draft.length}</span>
              )}
              <button className="btn ghost small" type="button" disabled={saving} onClick={() => setDraft(null)}>
                Отмена
              </button>
              <button
                className="btn small"
                type="submit"
                disabled={saving || draft.length > POST_LIMIT || (!draft.trim() && !post.media)}
              >
                {saving ? 'Сохраняю…' : 'Сохранить'}
              </button>
            </div>
            {editError && <p className="error">{editError}</p>}
          </form>
        ) : (
          post.body && (
            <p className="post-body">
              {highlight?.length ? markTerms(post.body, highlight) : <PostText text={post.body} hashtags />}
            </p>
          )
        )}

        {post.gallery && post.gallery.length > 1 ? <PostGallery items={post.gallery} /> : post.media && <PostMedia media={post.media} />}

        {post.shared?.kind === 'quote' && <QuoteCard post={post.shared.post} />}

        {/* Пока запись правится, ряд действий убран: «Сохранить» правку не должно
            соседствовать с «Сохранить» закладки. */}
        {draft == null && (
          <div className="post-actions">
            <button
              className={post.likedByMe ? 'act liked' : 'act'}
              type="button"
              onClick={() => void toggleLike()}
              disabled={!user}
              aria-pressed={post.likedByMe}
              title={user ? undefined : 'Войдите, чтобы отмечать записи'}
            >
              <Heart filled={post.likedByMe} />
              {post.likeCount > 0 && <span>{post.likeCount}</span>}
              <span className="sr-only">
                {post.likedByMe ? 'Снять отметку' : 'Отметить запись'}
              </span>
            </button>

            <button
              className={post.repostedByMe ? 'act reposted' : 'act'}
              type="button"
              aria-haspopup="menu"
              aria-expanded={menu != null}
              disabled={!user || post.author.private}
              title={
                !user ? 'Войдите, чтобы делиться записями' : post.author.private ? 'Записи закрытого профиля не репостят' : undefined
              }
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                setMenu(menu ? null : { x: r.left, y: r.bottom + 4 });
              }}
            >
              <Repeat />
              {repostCount > 0 && <span>{repostCount}</span>}
              <span className="sr-only">{post.repostedByMe ? 'Вы сделали репост' : 'Поделиться'}</span>
            </button>

            <button className={open ? 'act open' : 'act'} type="button" onClick={() => setOpen(!open)}>
              {post.commentCount === 0
                ? 'Ответить'
                : `${post.commentCount} ${plural(post.commentCount, 'ответ', 'ответа', 'ответов')}`}
            </button>

            <button
              className={post.bookmarkedByMe ? 'act saved' : 'act'}
              type="button"
              onClick={() => void toggleBookmark()}
              disabled={!user}
              aria-pressed={post.bookmarkedByMe}
              title={user ? undefined : 'Войдите, чтобы сохранять записи'}
            >
              <Flag filled={post.bookmarkedByMe} />
              <span>{post.bookmarkedByMe ? 'Сохранено' : 'Сохранить'}</span>
            </button>

            <button
              className="act post-more"
              type="button"
              aria-haspopup="menu"
              aria-expanded={more != null}
              title="Ещё"
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                setMore(more ? null : { x: r.left, y: r.bottom + 4 });
              }}
            >
              <Icon name="more" size={18} />
              <span className="sr-only">Действия с записью</span>
            </button>

            {/* Автору счётчик — кнопка статистики (и при нуле: посмотреть, что
                пока никто не видел, — тоже ответ); остальным — тихое число. */}
            {user?.id === post.author.id ? (
              <button className="post-views as-button" type="button" title="Статистика записи" onClick={() => setStatsOpen(true)}>
                <Icon name="eye" size={15} />
                {viewCount}
                <span className="sr-only"> {plural(viewCount, 'просмотр', 'просмотра', 'просмотров')}, статистика</span>
              </button>
            ) : (
              viewCount > 0 && (
                <span className="post-views" title={`Запись видели ${viewCount} ${plural(viewCount, 'человек', 'человека', 'человек')}`}>
                  <Icon name="eye" size={15} />
                  {viewCount}
                  <span className="sr-only"> {plural(viewCount, 'просмотр', 'просмотра', 'просмотров')}</span>
                </span>
              )
            )}
          </div>
        )}

        {reporting && (
          <ReportDialog
            targetType="post"
            targetId={post.id}
            subject={`Запись @${author.username}`}
            onClose={() => setReporting(false)}
          />
        )}

        {menu && (
          <RepostMenu
            at={menu}
            reposted={Boolean(post.repostedByMe)}
            onClose={() => setMenu(null)}
            onRepost={() => {
              setMenu(null);
              void toggleRepost();
            }}
            onQuote={() => {
              setMenu(null);
              setQuoting(true);
            }}
          />
        )}

        {more && (
          <PopupMenu at={more} label="Действия с записью" onClose={() => setMore(null)}>
            {item('link', 'Скопировать ссылку', () => void copyLink(), post.author.private ? 'Откроется только у подписчиков' : 'Запись откроется и без входа')}
            {canEdit && item('edit', 'Изменить', () => {
              setEditError(null);
              setDraft(post.body);
            }, 'Править можно двое суток после публикации')}
            {canContinue && item('plus', 'Продолжить', () => setContinuing(true), 'Следующая запись этой ветки')}
            {canPin && item(
              'pin',
              post.pinned ? 'Открепить' : 'Закрепить',
              () => void togglePin(),
              post.pinned ? undefined : 'Запись встанет наверху профиля; прежняя закреплённая открепится',
            )}
            {canDelete && item('trash', 'Удалить', () => onDelete(post.id), undefined, true)}
            {canReport && item('flag', 'Пожаловаться', () => setReporting(true), undefined, true)}
          </PopupMenu>
        )}

        {quoting && (
          <QuoteDialog
            post={post}
            onClose={() => setQuoting(false)}
            onPublished={(quote) => {
              onPatch(post.id, { repostCount: repostCount + 1 });
              if (onCreated) onCreated(quote);
              else setQuoted(quote.id);
            }}
          />
        )}

        {statsOpen && <PostStatsDialog postId={post.id} onClose={() => setStatsOpen(false)} />}

        {continuing && (
          <ContinueDialog
            post={post}
            onClose={() => setContinuing(false)}
            onPublished={(next) => {
              const base = post.thread ?? { rootId: post.id, position: 1, length: 1, prevId: null, nextId: null };
              onPatch(post.id, { thread: { ...base, nextId: next.id, length: next.thread?.length ?? base.length + 1 } });
              if (onCreated) onCreated(next);
              else setQuoted(next.id);
            }}
          />
        )}

        {quoted != null && (
          <p className="post-note" role="status">
            Цитата опубликована. <Link to={`/p/${quoted}`}>Открыть</Link>
          </p>
        )}

        {linkNote && (
          <p className="post-note" role="status">
            {linkNote}
          </p>
        )}

        {shareError && <p className="error">{shareError}</p>}
        {pinError && <p className="error">{pinError}</p>}
        {likeError && <p className="error">{likeError}</p>}
        {bookmarkError && <p className="error">{bookmarkError}</p>}

        {open && (
          <CommentThread
            postId={post.id}
            postAuthorId={author.id}
            onCountChange={(delta) => onPatch(post.id, { commentCount: post.commentCount + delta })}
          />
        )}
      </div>
    </article>
  );
}
