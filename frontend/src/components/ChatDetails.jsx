import React, { useState } from 'react';
import { useDispatch } from 'react-redux';
import { Ban, FileText, ShieldAlert } from 'lucide-react';
import Avatar from './Avatar';
import { Modal } from './ui';
import { messagesApi } from '../api/resources';
import { pushToast } from '../features/ui/uiSlice';
import { confirmAction } from '../utils/confirm';
import { errorMessage } from '../utils/format';

export default function ChatDetails({ thread, onClose, onChange }) {
  const dispatch = useDispatch();
  const { participant, messages, connection } = thread;
  const [nickname, setNickname] = useState(connection.nickname || '');
  const [busy, setBusy] = useState(false);

  const run = async (request, success) => {
    setBusy(true);
    try {
      const { data } = await request();
      onChange(data.connection || {});
      dispatch(pushToast(success, 'success'));
    } catch (err) {
      dispatch(pushToast(errorMessage(err, 'Could not update this conversation.'), 'error'));
    } finally {
      setBusy(false);
    }
  };

  const toggleBlock = async () => {
    const block = !connection.blocked;
    if (block && !(await confirmAction({ title: `Block @${participant.username}?`, message: 'They can’t message you, and you won’t see each other on the map.', confirmLabel: 'Block', danger: true }))) return;
    run(() => messagesApi.updateSettings(participant._id, { blocked: block }), block ? 'Account blocked.' : 'Account unblocked.');
  };

  const report = async () => {
    if (!(await confirmAction({ title: 'Report this conversation?', message: 'It will move to your spam folder.', confirmLabel: 'Report', danger: true }))) return;
    await run(() => messagesApi.reportConversation(participant._id), 'Reported and moved to spam.');
    onClose();
  };

  const photos = messages.filter((m) => ['image', 'gif', 'video'].includes(m.media?.type));
  const files = messages.filter((m) => m.media?.type === 'file');

  return (
    <Modal title="Details" onClose={onClose} className="sm:max-w-sm">
      <div className="safe-bottom space-y-5 p-4">
        <div className="flex flex-col items-center text-center">
          <Avatar src={participant.profilePicture?.url} alt={participant.username} size="lg" />
          <p className="mt-2 text-sm font-bold">{participant.displayName || participant.username}</p>
          <p className="text-xs text-slate-faint">@{participant.username}</p>
        </div>
        <form onSubmit={(e) => { e.preventDefault(); run(() => messagesApi.updateSettings(participant._id, { nickname }), 'Nickname saved.'); }} className="flex gap-2">
          <input value={nickname} onChange={(e) => setNickname(e.target.value)} maxLength={50} placeholder="Nickname" className="field !py-2" />
          <button type="submit" disabled={busy} className="btn-secondary">Save</button>
        </form>
        <section>
          <h3 className="mb-2 text-sm font-bold">Shared photos and videos</h3>
          {photos.length ? (
            <div className="grid grid-cols-3 gap-1">
              {photos.map((m) => (
                <a key={m._id} href={m.media.url} target="_blank" rel="noreferrer" className="aspect-square overflow-hidden rounded-md bg-ink-soft">
                  {m.media.type === 'video' ? <video src={`${m.media.url}#t=0.1`} muted className="h-full w-full object-cover" /> : <img src={m.media.url} alt="Shared" className="h-full w-full object-cover" />}
                </a>
              ))}
            </div>
          ) : <p className="text-xs text-slate-faint">Nothing shared yet.</p>}
        </section>
        {files.length > 0 && (
          <section className="space-y-1">
            <h3 className="text-sm font-bold">Files</h3>
            {files.map((m) => <a key={m._id} href={m.media.url} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-sm text-sky-500"><FileText size={15} />Open shared file</a>)}
          </section>
        )}
        <div className="border-t border-ink-line pt-3">
          <button type="button" onClick={toggleBlock} disabled={busy} className="flex w-full items-center gap-3 py-2.5 text-sm font-semibold text-coral"><Ban size={18} />{connection.blocked ? 'Unblock' : 'Block'}</button>
          <button type="button" onClick={report} disabled={busy} className="flex w-full items-center gap-3 py-2.5 text-sm font-semibold text-coral"><ShieldAlert size={18} />Report</button>
        </div>
      </div>
    </Modal>
  );
}
