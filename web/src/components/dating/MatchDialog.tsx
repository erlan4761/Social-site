import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import type { DatingCard, DatingProfile } from '../../api';

/** Взаимная симпатия: оба фото рядом и сразу переписка. */
export function MatchDialog({ me, match, onClose }: { me: DatingProfile; match: DatingCard & { username: string }; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const closeHandler = useRef(onClose);
  closeHandler.current = onClose;

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    el.showModal();
    const onNativeClose = () => closeHandler.current();
    el.addEventListener('close', onNativeClose);
    return () => el.removeEventListener('close', onNativeClose);
  }, []);

  return (
    <dialog className="sheet dating-match" ref={dialog} aria-labelledby="dating-match-title">
      <div className="dating-pair" aria-hidden="true">
        {me.photos[0] && <img src={me.photos[0].url} alt="" />}
        {match.photos[0] && <img src={match.photos[0].url} alt="" />}
      </div>
      <h2 className="sheet-title" id="dating-match-title">
        Это взаимно
      </h2>
      <p>Вы и {match.name} понравились друг другу. Теперь вам видны профили друг друга, и можно написать.</p>
      <div className="sheet-foot">
        <button className="btn ghost" type="button" onClick={() => dialog.current?.close()}>
          Смотреть дальше
        </button>
        <Link className="btn" to={`/messages/${match.username}`}>
          Написать
        </Link>
      </div>
    </dialog>
  );
}
