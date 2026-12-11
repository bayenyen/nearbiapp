import React, { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Plus } from 'lucide-react';
import Avatar from './Avatar';
import StoryViewer from './StoryViewer';
import { storiesApi } from '../api/resources';
import { openCreate } from '../features/ui/uiSlice';
import { sameId, userId } from '../utils/format';

export default function StoriesBar() {
  const dispatch = useDispatch();
  const me = useSelector((s) => s.auth.user);
  const version = useSelector((s) => s.ui.storiesVersion);
  const [stories, setStories] = useState([]);
  const [viewing, setViewing] = useState(null); // { groups, index }

  useEffect(() => {
    storiesApi.getAll().then(({ data }) => setStories(data.stories || [])).catch(() => {});
  }, [version]);

  // One entry per author: yours first, then accounts with something unseen.
  const { mine, others } = useMemo(() => {
    const byAuthor = new Map();
    stories.forEach((story) => {
      const id = String(story.author?._id);
      if (!byAuthor.has(id)) byAuthor.set(id, { author: story.author, stories: [] });
      byAuthor.get(id).stories.push(story);
    });
    const all = [...byAuthor.values()];
    const unseen = (g) => g.stories.some((s) => !s.seen);
    return {
      mine: all.find((g) => sameId(g.author._id, userId(me))),
      others: all.filter((g) => !sameId(g.author._id, userId(me))).sort((a, b) => Number(unseen(b)) - Number(unseen(a))),
    };
  }, [stories, me]);

  const open = (group) => {
    const groups = [...(mine ? [mine] : []), ...others];
    setViewing({ groups, index: groups.indexOf(group) });
  };

  return (
    <div className="border-b border-ink-line">
      <div className="no-scrollbar flex gap-3 overflow-x-auto px-3 py-3 sm:px-0">
        <div className="relative w-[72px] shrink-0 text-center">
          <button type="button" onClick={() => (mine ? open(mine) : dispatch(openCreate('story')))} className="mx-auto block" aria-label="Your story">
            <Avatar src={me?.profilePicture?.url} alt={me?.username} size="lg" ring={mine ? 'story' : 'seen'} />
          </button>
          <button type="button" onClick={() => dispatch(openCreate('story'))} className="absolute left-[46px] top-11 flex h-6 w-6 items-center justify-center rounded-full border-2 border-ink bg-sky-500 text-white" aria-label="Add to your story">
            <Plus size={14} strokeWidth={3} />
          </button>
          <p className="mt-1 truncate text-xs text-slate-faint">Your story</p>
        </div>
        {others.map((group) => (
          <button key={group.author._id} type="button" onClick={() => open(group)} className="w-[72px] shrink-0 text-center">
            <Avatar src={group.author.profilePicture?.url} alt={group.author.username} size="lg" ring={group.stories.some((s) => !s.seen) ? 'story' : 'seen'} className="mx-auto" />
            <p className="mt-1 truncate text-xs">{group.author.username}</p>
          </button>
        ))}
      </div>

      {viewing && (
        <StoryViewer
          groups={viewing.groups}
          startGroup={viewing.index}
          onClose={() => setViewing(null)}
          onSeen={(id) => setStories((list) => list.map((s) => (s._id === id ? { ...s, seen: true } : s)))}
          onRemoved={(id) => setStories((list) => list.filter((s) => s._id !== id))}
        />
      )}
    </div>
  );
}
