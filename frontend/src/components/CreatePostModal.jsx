import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { CircleFadingPlus, Grid3x3, ImagePlus, X } from 'lucide-react';
import Avatar from './Avatar';
import { Modal, Switch } from './ui';
import { closeCreate, openCreate, pushToast, storyAdded } from '../features/ui/uiSlice';
import { postCreated } from '../features/posts/postsSlice';
import { postsApi, storiesApi, usersApi } from '../api/resources';
import { confirmAction } from '../utils/confirm';
import { errorMessage } from '../utils/format';

const MAX_FILES = 12;
const FILTERS = [
  ['Normal', 'none'],
  ['Bright', 'brightness(1.12) saturate(1.1)'],
  ['Warm', 'sepia(0.28) saturate(1.35)'],
  ['Cool', 'hue-rotate(12deg) saturate(1.1) brightness(1.04)'],
  ['Vivid', 'contrast(1.15) saturate(1.45)'],
  ['Fade', 'contrast(0.86) brightness(1.1) saturate(0.85)'],
  ['Mono', 'grayscale(1) contrast(1.1)'],
];
// Safari below 18 can't draw filters, so the picker is hidden there.
const canFilter = typeof CanvasRenderingContext2D !== 'undefined' && 'filter' in CanvasRenderingContext2D.prototype;

async function applyFilter(file, filter) {
  if (filter === 'none' || !file.type.startsWith('image/') || file.type === 'image/gif') return file;
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 2048 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext('2d');
  context.filter = filter;
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
  return blob ? new File([blob], file.name.replace(/\.\w+$/, '.jpg'), { type: 'image/jpeg' }) : file;
}

function usePreviews(files) {
  const [previews, setPreviews] = useState([]);
  useEffect(() => {
    const next = files.map((file) => ({ url: URL.createObjectURL(file), video: file.type.startsWith('video/') }));
    setPreviews(next);
    return () => next.forEach((p) => URL.revokeObjectURL(p.url));
  }, [files]);
  return previews;
}

export default function CreateModal() {
  const mode = useSelector((s) => s.ui.createMode);
  const dispatch = useDispatch();
  if (!mode) return null;
  const close = () => dispatch(closeCreate());

  if (mode === 'menu') {
    return (
      <Modal title="Create" onClose={close} className="sm:max-w-xs">
        <div className="safe-bottom p-2">
          {[['post', Grid3x3, 'Post or reel'], ['story', CircleFadingPlus, 'Story']].map(([value, Icon, label]) => (
            <button key={value} type="button" onClick={() => dispatch(openCreate(value))} className="flex w-full items-center gap-4 rounded-xl px-4 py-4 text-sm font-semibold hover:bg-ink-soft">
              <Icon size={22} /> {label}
            </button>
          ))}
        </div>
      </Modal>
    );
  }
  return <Composer key={mode} story={mode === 'story'} onDone={close} />;
}

function Composer({ story, onDone }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const me = useSelector((s) => s.auth.user);
  const [files, setFiles] = useState([]);
  const [text, setText] = useState('');
  const [filter, setFilter] = useState('none');
  const [asReel, setAsReel] = useState(true);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [mention, setMention] = useState(null);
  const [suggestions, setSuggestions] = useState([]);
  const textarea = useRef(null);
  const previews = usePreviews(files);
  const limit = story ? 1 : MAX_FILES;
  const hasVideo = previews.some((p) => p.video);
  const hasImage = previews.some((p) => !p.video);

  useEffect(() => {
    if (!mention) return setSuggestions([]);
    const timer = setTimeout(() => {
      usersApi.getMentionSuggestions(mention.query)
        .then(({ data }) => setSuggestions(data.users || []))
        .catch(() => setSuggestions([]));
    }, 150);
    return () => clearTimeout(timer);
  }, [mention]);

  const addFiles = (list) => {
    const media = Array.from(list || []).filter((f) => f.type.startsWith('image/') || f.type.startsWith('video/'));
    if (!media.length) return;
    setFiles((current) => (story ? media.slice(0, 1) : [...current, ...media].slice(0, limit)));
  };

  const close = async () => {
    if (busy) return;
    if ((files.length || text.trim()) && !(await confirmAction({ title: `Discard this ${story ? 'story' : 'post'}?`, confirmLabel: 'Discard', danger: true }))) return;
    onDone();
  };

  const onText = (event) => {
    const { value, selectionStart } = event.target;
    setText(value);
    const match = !story && value.slice(0, selectionStart).match(/(^|\s)@([a-zA-Z0-9._]*)$/);
    setMention(match ? { query: match[2], start: selectionStart - match[2].length - 1, end: selectionStart } : null);
  };

  const insertMention = (user) => {
    const value = `${text.slice(0, mention.start)}@${user.username} ${text.slice(mention.end)}`;
    setText(value);
    setMention(null);
    textarea.current?.focus();
  };

  const submit = async () => {
    setBusy(true);
    try {
      const ready = await Promise.all(files.map((file) => applyFilter(file, filter)));
      const form = new FormData();
      if (story) {
        if (text.trim()) form.append('text', text.trim());
        if (ready[0]) form.append('media', ready[0]);
        await storiesApi.create(form);
        dispatch(storyAdded());
        dispatch(pushToast('Added to your story', 'success'));
      } else {
        form.append('caption', text);
        if (hasVideo && asReel) form.append('postType', 'reel');
        ready.forEach((file) => form.append('media', file));
        const { data } = await postsApi.createPost(form);
        dispatch(postCreated(data.post));
        dispatch(pushToast('Your post is live', 'success'));
        navigate('/feed');
      }
      onDone();
    } catch (err) {
      dispatch(pushToast(errorMessage(err, 'Upload failed.'), 'error'));
      setBusy(false);
    }
  };

  const ready = files.length > 0 || text.trim().length > 0;
  const footer = (
    <div className="p-3">
      <button type="button" onClick={submit} disabled={!ready || busy} className="btn-brand w-full !py-3">
        {busy ? 'Uploading…' : story ? 'Share to your story' : 'Share'}
      </button>
    </div>
  );

  return (
    <Modal title={story ? 'New story' : 'New post'} onClose={close} footer={footer} className="sm:max-w-lg">
      <div className="space-y-4 p-4">
        {previews.length === 0 ? (
          <label
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => { e.preventDefault(); setDragging(false); addFiles(e.dataTransfer.files); }}
            className={`flex cursor-pointer flex-col items-center gap-3 rounded-2xl border-2 border-dashed px-6 py-10 text-center ${dragging ? 'border-coral bg-coral/5' : 'border-ink-line'}`}
          >
            <ImagePlus size={44} strokeWidth={1.3} />
            <span className="text-sm font-semibold">{story ? 'Add a photo or video' : 'Choose photos and videos'}</span>
            <span className="btn-primary">Select from device</span>
            <input type="file" accept="image/*,video/*" multiple={!story} className="sr-only" onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
          </label>
        ) : (
          <>
            <div className="no-scrollbar flex snap-x gap-2 overflow-x-auto">
              {previews.map((preview, index) => (
                <div key={preview.url} className={`relative shrink-0 snap-center overflow-hidden rounded-xl bg-black ${previews.length === 1 ? 'w-full' : 'w-3/4'} ${story ? 'aspect-[9/16] max-h-[45dvh]' : 'aspect-[4/5] max-h-[45dvh]'}`}>
                  {preview.video ? (
                    <video src={preview.url} controls playsInline className="h-full w-full object-contain" />
                  ) : (
                    <img src={preview.url} alt="" style={{ filter }} className="h-full w-full object-contain" />
                  )}
                  <button type="button" onClick={() => setFiles((f) => f.filter((_, i) => i !== index))} className="absolute right-2 top-2 rounded-full bg-black/70 p-1.5 text-white" aria-label="Remove">
                    <X size={14} />
                  </button>
                </div>
              ))}
              {!story && files.length < limit && (
                <label className="flex w-24 shrink-0 cursor-pointer items-center justify-center rounded-xl border-2 border-dashed border-ink-line" aria-label="Add more">
                  <ImagePlus size={26} />
                  <input type="file" accept="image/*,video/*" multiple className="sr-only" onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
                </label>
              )}
            </div>
            {canFilter && hasImage && (
              <div className="no-scrollbar flex gap-2 overflow-x-auto" role="group" aria-label="Filters">
                {FILTERS.map(([name, value]) => (
                  <button key={name} type="button" onClick={() => setFilter(value)} className="shrink-0 text-center text-[11px] font-semibold">
                    <span className={`block h-16 w-16 overflow-hidden rounded-lg ring-2 ${filter === value ? 'ring-coral' : 'ring-transparent'}`}>
                      <img src={previews.find((p) => !p.video).url} alt="" style={{ filter: value }} className="h-full w-full object-cover" />
                    </span>
                    {name}
                  </button>
                ))}
              </div>
            )}
          </>
        )}

        <div className="flex gap-3">
          <Avatar src={me?.profilePicture?.url} alt={me?.username} size="sm" />
          <textarea
            ref={textarea}
            value={text}
            onChange={onText}
            rows={story ? 2 : 4}
            maxLength={story ? 280 : 2200}
            placeholder={story ? 'Add text to your story…' : 'Write a caption… use #hashtags and @mentions'}
            className="min-w-0 flex-1 resize-none bg-transparent text-sm outline-none placeholder:text-slate-mute"
          />
        </div>
        {mention && suggestions.length > 0 && (
          <div className="overflow-hidden rounded-xl border border-ink-line">
            {suggestions.map((user) => (
              <button key={user._id} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => insertMention(user)} className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-ink-soft">
                <Avatar src={user.profilePicture?.url} alt={user.username} size="sm" />
                <span className="text-sm font-semibold">{user.username}</span>
              </button>
            ))}
          </div>
        )}
        {!story && hasVideo && (
          <div className="flex items-center justify-between border-t border-ink-line pt-3 text-sm font-semibold">
            Also share as a reel
            <Switch checked={asReel} onChange={setAsReel} label="Share as a reel" />
          </div>
        )}
      </div>
    </Modal>
  );
}
