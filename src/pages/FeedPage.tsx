import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Award,
  CalendarPlus,
  Camera,
  Check,
  CheckCircle2,
  Film,
  Flag,
  Flame,
  MapPin,
  MessageCircle,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Swords,
  Trophy,
  UserCheck,
  UserPlus,
  X,
  Youtube,
} from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { evaluatePlayerAchievements } from '@/lib/achievements';
import { extractYouTubeId } from '@/lib/calendar';
import { AddToCalendarButton } from '@/components/AddToCalendarButton';
import { BowlerLink } from '@/components/BowlerLink';
import { HeadToHeadBadge } from '@/components/HeadToHeadBadge';
import { InviteMatchModal } from '@/components/InviteMatchModal';
import { MentionCommentInput } from '@/components/MentionCommentInput';
import { MentionText } from '@/components/MentionText';
import type { ChallengeMode, FeedPostType, ReactionType } from '@/types/database';

type FeedTab = 'newsfeed' | 'challenges';
type ComposerMode = 'media' | 'youtube' | 'open_plan' | 'brag';

const REACTIONS: { id: ReactionType; emoji: string; label: string }[] = [
  { id: 'strike', emoji: '🎳', label: 'Strike' },
  { id: 'turkey', emoji: '🦃', label: 'Turkey' },
  { id: 'fire', emoji: '🔥', label: 'Fire' },
  { id: 'clutch', emoji: '👏', label: 'Clutch' },
  { id: 'gutter', emoji: '😂', label: 'Oof' },
];

export const FeedPage: React.FC = () => {
  const {
    state,
    currentUser,
    getProfile,
    createFeedPost,
    setFeedReaction,
    togglePlanRsvp,
    addComment,
    toggleFollow,
    respondChallenge,
    counterChallenge,
    completeChallenge,
    confirmChallengeScores,
    disputeChallengeScores,
    uploadMediaFile,
  } = useAppData();

  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = (searchParams.get('tab') as FeedTab) || 'newsfeed';
  const [activeTab, setActiveTab] = useState<FeedTab>(
    initialTab === 'challenges' ? 'challenges' : 'newsfeed',
  );

  // Feed Filter & Composer
  const [postFilter, setPostFilter] = useState<'all' | FeedPostType>('all');
  const [composerMode, setComposerMode] = useState<ComposerMode>('media');
  const [postContent, setPostContent] = useState('');
  const [postImage, setPostImage] = useState<string | null>(null);
  const [postVideo, setPostVideo] = useState<string | null>(null);
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [planAlley, setPlanAlley] = useState(currentUser?.home_alley || 'Metro Lanes');
  const [planStartsAt, setPlanStartsAt] = useState(() => {
    const d = new Date(Date.now() + 2 * 86400000);
    d.setHours(19, 30, 0, 0);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T19:30`;
  });
  const [planSpots, setPlanSpots] = useState<number>(4);
  const [selectedGameId, setSelectedGameId] = useState('');
  const [selectedAchievementId, setSelectedAchievementId] = useState('');
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [posting, setPosting] = useState(false);
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});
  const commentInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const [highlightedPostId, setHighlightedPostId] = useState<string | null>(null);
  const [highlightedCommentId, setHighlightedCommentId] = useState<string | null>(null);

  // Invite / Challenge modals
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteMode, setInviteMode] = useState<ChallengeMode>('competitive');

  // Counter-propose state for challenges
  const [counterId, setCounterId] = useState<string | null>(null);
  const [counterAt, setCounterAt] = useState('');
  const [counterAlley, setCounterAlley] = useState('Metro Lanes');

  // Score completion state
  const [completingId, setCompletingId] = useState<string | null>(null);
  const [cScore, setCScore] = useState<number>(550);
  const [oScore, setOScore] = useState<number>(520);

  useEffect(() => {
    const t = searchParams.get('tab');
    if (t === 'challenges' || t === 'newsfeed') setActiveTab(t);

    const targetPost = searchParams.get('post');
    const targetComment = searchParams.get('comment');
    if (targetPost) {
      setActiveTab('newsfeed');
      setPostFilter('all');
      setHighlightedPostId(targetPost);
      setHighlightedCommentId(targetComment);

      const scrollTimer = window.setTimeout(() => {
        const el =
          (targetComment ? document.getElementById(`comment-${targetComment}`) : null) ??
          document.getElementById(`post-${targetPost}`);
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 80);

      const clearTimer = window.setTimeout(() => {
        setHighlightedPostId(null);
        setHighlightedCommentId(null);
      }, 3600);

      return () => {
        window.clearTimeout(scrollTimer);
        window.clearTimeout(clearTimer);
      };
    }
  }, [searchParams]);

  const changeTab = (tab: FeedTab) => {
    setActiveTab(tab);
    setSearchParams({ tab });
  };

  const followingSet = useMemo(
    () =>
      new Set(
        state.follows
          .filter((f) => f.follower_id === currentUser?.id)
          .map((f) => f.following_id),
      ),
    [state.follows, currentUser?.id],
  );

  const myUnlockedAchievements = useMemo(
    () =>
      currentUser
        ? evaluatePlayerAchievements(currentUser.id, state).filter((a) => a.unlocked)
        : [],
    [currentUser, state],
  );

  const myRecentGames = useMemo(
    () =>
      state.games
        .filter((g) => g.player_id === currentUser?.id)
        .sort((a, b) => new Date(b.played_at).getTime() - new Date(a.played_at).getTime())
        .slice(0, 10),
    [state.games, currentUser?.id],
  );

  const filteredPosts = useMemo(
    () =>
      [...state.feedPosts]
        .filter((p) => (postFilter === 'all' ? true : p.post_type === postFilter))
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()),
    [state.feedPosts, postFilter],
  );

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setMediaError(null);
    const url = await uploadMediaFile('feed-photos', file);
    setPostImage(url);
    setPostVideo(null);
  };

  const handleVideoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setMediaError(null);
    try {
      const url = await uploadMediaFile('feed-videos', file);
      setPostVideo(url);
      setPostImage(null);
    } catch (err) {
      setMediaError(err instanceof Error ? err.message : 'Could not attach video clip.');
    }
  };

  const previewYouTubeId = extractYouTubeId(youtubeUrl);

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    setMediaError(null);
    setPosting(true);
    try {
      if (composerMode === 'youtube') {
        if (!previewYouTubeId) {
          setMediaError('Please enter a valid YouTube video URL.');
          return;
        }
        await createFeedPost({
          post_type: 'youtube',
          content: postContent.trim() || 'Check out this bowling video!',
          youtube_url: youtubeUrl.trim(),
        });
        setYoutubeUrl('');
      } else if (composerMode === 'open_plan') {
        await createFeedPost({
          post_type: 'open_plan',
          content:
            postContent.trim() ||
            `Heading down for open bowling at ${planAlley} — tap +1 if you want to join!`,
          plan_alley: planAlley.trim() || 'Metro Lanes',
          plan_starts_at: new Date(planStartsAt).toISOString(),
          plan_spots: planSpots || null,
        });
      } else if (composerMode === 'brag') {
        if (selectedAchievementId) {
          const ach = myUnlockedAchievements.find((a) => a.id === selectedAchievementId);
          await createFeedPost({
            post_type: 'achievement',
            content:
              postContent.trim() ||
              `Unlocked ${ach?.emoji ?? '🏆'} ${ach?.title ?? 'Achievement'}! ${ach?.description ?? ''}`,
            achievement_id: selectedAchievementId,
          });
          setSelectedAchievementId('');
        } else if (selectedGameId) {
          const g = myRecentGames.find((gm) => gm.id === selectedGameId);
          await createFeedPost({
            post_type: (g?.scratch_score ?? 0) >= 200 ? 'high_game' : 'score_share',
            content:
              postContent.trim() ||
              `Rolled a ${g?.scratch_score ?? 0} ${g?.game_type === 'tournament' ? 'official league' : g?.game_type} game at ${g?.alley_name || 'Metro Lanes'}!`,
            related_game_id: selectedGameId,
          });
          setSelectedGameId('');
        } else {
          return;
        }
      } else {
        if (!postContent.trim() && !postImage && !postVideo) return;
        const postType: FeedPostType = postVideo ? 'video' : postImage ? 'photo' : 'general';
        await createFeedPost({
          post_type: postType,
          content: postContent.trim() || 'At the lanes!',
          image_url: postImage,
          video_url: postVideo,
        });
        setPostImage(null);
        setPostVideo(null);
      }
      setPostContent('');
    } finally {
      setPosting(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-[#1E2433]">
            Alley Buzz & Invites 📣
          </h1>
          <p className="text-xs sm:text-sm text-[#5A6478] font-medium">
            Share clips, coaching videos, open lane plans (+1), and in-person match invites.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setInviteMode('practice');
              setInviteOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-white border-2 border-[#E6DFD2] hover:border-sky-400 text-[#1E2433] text-xs font-bold cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5 text-sky-600" />
            Practice Invite
          </button>
          <button
            type="button"
            onClick={() => {
              setInviteMode('competitive');
              setInviteOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl alley-btn-primary text-xs font-bold cursor-pointer"
          >
            <Swords className="h-4 w-4" />
            Challenge
          </button>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="grid grid-cols-2 gap-1.5 bg-white p-1.5 rounded-2xl border-2 border-[#E6DFD2] shadow-[0_2px_0_#E5DEC9]">
        <button
          type="button"
          onClick={() => changeTab('newsfeed')}
          className={`py-2 rounded-xl text-xs font-bold cursor-pointer transition ${
            activeTab === 'newsfeed'
              ? 'bg-teal-500 text-white shadow-xs'
              : 'text-[#5A6478] hover:text-[#1E2433]'
          }`}
        >
          Alley Feed
        </button>
        <button
          type="button"
          onClick={() => changeTab('challenges')}
          className={`py-2 rounded-xl text-xs font-bold cursor-pointer transition ${
            activeTab === 'challenges'
              ? 'bg-teal-500 text-white shadow-xs'
              : 'text-[#5A6478] hover:text-[#1E2433]'
          }`}
        >
          Invites & Matches ⚔️ (
          {
            state.challenges.filter(
              (c) => c.status === 'pending' || c.status === 'accepted',
            ).length
          }
          )
        </button>
      </div>

      {activeTab === 'newsfeed' ? (
        <div className="space-y-5">
          {/* Rich Composer */}
          <form onSubmit={handleCreatePost} className="alley-card p-4 space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'media', label: 'Photo / Clip', icon: Camera },
                  { id: 'youtube', label: 'YouTube Video', icon: Youtube },
                  { id: 'open_plan', label: 'Open Bowling Plan (+1)', icon: CalendarPlus },
                  { id: 'brag', label: 'Score / Badge', icon: Award },
                ] as { id: ComposerMode; label: string; icon: React.ComponentType<{ className?: string }> }[]
              ).map((m) => {
                const Icon = m.icon;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setComposerMode(m.id);
                      setMediaError(null);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border-2 cursor-pointer transition ${
                      composerMode === m.id
                        ? 'bg-teal-50 border-teal-400 text-teal-900'
                        : 'bg-[#FAF6EE] border-[#E6DFD2] text-[#5A6478]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {m.label}
                  </button>
                );
              })}
            </div>

            {composerMode === 'youtube' && (
              <div className="space-y-2">
                <input
                  type="url"
                  required
                  value={youtubeUrl}
                  onChange={(e) => setYoutubeUrl(e.target.value)}
                  placeholder="Paste YouTube coaching or highlight URL (e.g. https://youtu.be/...)"
                  className="w-full px-3.5 py-2 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-xs font-semibold text-[#1E2433]"
                />
                {previewYouTubeId && (
                  <div className="aspect-video rounded-2xl overflow-hidden border-2 border-[#E6DFD2]">
                    <iframe
                      title="YouTube preview"
                      src={`https://www.youtube-nocookie.com/embed/${previewYouTubeId}`}
                      className="w-full h-full"
                      allowFullScreen
                    />
                  </div>
                )}
              </div>
            )}

            {composerMode === 'open_plan' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-3 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2]">
                <div>
                  <label className="block text-[10px] font-bold text-[#5A6478] uppercase mb-1">
                    Alley
                  </label>
                  <input
                    type="text"
                    required
                    value={planAlley}
                    onChange={(e) => setPlanAlley(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-xl bg-white border border-[#E6DFD2] text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-[#5A6478] uppercase mb-1">
                    When
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={planStartsAt}
                    onChange={(e) => setPlanStartsAt(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-xl bg-white border border-[#E6DFD2] text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-[#5A6478] uppercase mb-1">
                    Max Bowlers (Opt)
                  </label>
                  <input
                    type="number"
                    min={2}
                    max={20}
                    value={planSpots}
                    onChange={(e) => setPlanSpots(Number(e.target.value))}
                    className="w-full px-3 py-1.5 rounded-xl bg-white border border-[#E6DFD2] text-xs font-semibold"
                  />
                </div>
              </div>
            )}

            {composerMode === 'brag' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <select
                  value={selectedGameId}
                  onChange={(e) => {
                    setSelectedGameId(e.target.value);
                    if (e.target.value) setSelectedAchievementId('');
                  }}
                  className="w-full px-3 py-2 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-xs font-semibold text-[#1E2433]"
                >
                  <option value="">-- Share a Recent Score --</option>
                  {myRecentGames.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.scratch_score} ({g.game_type}) • {new Date(g.played_at).toLocaleDateString()}
                    </option>
                  ))}
                </select>
                <select
                  value={selectedAchievementId}
                  onChange={(e) => {
                    setSelectedAchievementId(e.target.value);
                    if (e.target.value) setSelectedGameId('');
                  }}
                  className="w-full px-3 py-2 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-xs font-semibold text-[#1E2433]"
                >
                  <option value="">-- Or Share an Achievement --</option>
                  {myUnlockedAchievements.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.emoji} {a.title}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <textarea
              rows={2}
              value={postContent}
              onChange={(e) => setPostContent(e.target.value)}
              placeholder={
                composerMode === 'open_plan'
                  ? 'Tell the club about your bowling session plan…'
                  : 'Share a turkey clip, coaching tip, or alley hype…'
              }
              className="w-full px-3.5 py-2.5 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-sm text-[#1E2433] focus:outline-none focus:bg-white focus:border-teal-500"
            />

            {mediaError && (
              <div className="text-xs font-bold text-rose-600">{mediaError}</div>
            )}

            {postImage && (
              <div className="relative rounded-2xl overflow-hidden border-2 border-[#E6DFD2] max-h-56">
                <img src={postImage} alt="Preview" className="w-full object-cover max-h-56" />
                <button
                  type="button"
                  onClick={() => setPostImage(null)}
                  className="absolute top-2 right-2 p-1 rounded-full bg-white/90 text-[#1E2433] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {postVideo && (
              <div className="relative rounded-2xl overflow-hidden border-2 border-[#E6DFD2] bg-black">
                <video src={postVideo} controls className="w-full max-h-64" />
                <button
                  type="button"
                  onClick={() => setPostVideo(null)}
                  className="absolute top-2 right-2 p-1 rounded-full bg-white/90 text-[#1E2433] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              {composerMode === 'media' ? (
                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FAF6EE] border-2 border-[#E6DFD2] hover:border-teal-400 text-xs font-bold text-[#1E2433] cursor-pointer">
                    <Camera className="h-3.5 w-3.5 text-teal-600" />
                    Photo
                    <input type="file" accept="image/*" onChange={handlePhotoSelect} className="hidden" />
                  </label>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FAF6EE] border-2 border-[#E6DFD2] hover:border-teal-400 text-xs font-bold text-[#1E2433] cursor-pointer">
                    <Film className="h-3.5 w-3.5 text-rose-500" />
                    Short Clip (≤25MB)
                    <input
                      type="file"
                      accept="video/mp4,video/webm,video/quicktime"
                      onChange={handleVideoSelect}
                      className="hidden"
                    />
                  </label>
                </div>
              ) : (
                <span className="text-[11px] font-medium text-[#5A6478]">
                  Visible to all High-Rollers members
                </span>
              )}

              <button
                type="submit"
                disabled={posting}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl alley-btn-primary text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                <Send className="h-3.5 w-3.5" />
                {posting ? 'Posting…' : 'Post to Feed'}
              </button>
            </div>
          </form>

          {/* Feed Filters */}
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: 'All Buzz' },
                { id: 'open_plan', label: 'Bowling Plans (+1)' },
                { id: 'hype_match', label: 'Featured Matches' },
                { id: 'youtube', label: 'Videos' },
                { id: 'high_game', label: 'High Games' },
                { id: 'achievement', label: 'Achievements' },
              ] as { id: 'all' | FeedPostType; label: string }[]
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setPostFilter(f.id)}
                className={`px-3 py-1 rounded-full text-[11px] font-bold border cursor-pointer ${
                  postFilter === f.id
                    ? 'bg-teal-500 border-teal-600 text-white'
                    : 'bg-white border-[#E6DFD2] text-[#5A6478]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Posts */}
          <div className="space-y-4">
            {filteredPosts.map((post) => {
              const author = getProfile(post.author_id);
              const comments = state.feedComments.filter((c) => c.post_id === post.id);
              const postReactions = state.feedReactions.filter((r) => r.post_id === post.id);
              const myReaction = currentUser
                ? postReactions.find((r) => r.player_id === currentUser.id)?.reaction
                : undefined;
              const planRsvps = state.feedPlanRsvps.filter((r) => r.post_id === post.id);
              const joinedPlan = Boolean(
                currentUser && planRsvps.some((r) => r.player_id === currentUser.id),
              );
              const ytId = extractYouTubeId(post.youtube_url);
              const isFollowing = followingSet.has(post.author_id);

              return (
                <article
                  key={post.id}
                  id={`post-${post.id}`}
                  className={`alley-card transition-shadow ${
                    highlightedPostId === post.id && !highlightedCommentId
                      ? 'ring-2 ring-teal-400'
                      : ''
                  }`}
                >
                  <div className="p-4 sm:p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <BowlerLink
                        profile={author}
                        playerId={post.author_id}
                        avatarSize="md"
                        subtitle={new Date(post.created_at).toLocaleString([], {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      />
                      <div className="flex items-center gap-2">
                        {post.post_type === 'hype_match' && (
                          <span className="px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-bold flex items-center gap-1">
                            <Flame className="h-3 w-3" /> {post.hype_label || 'Featured'}
                          </span>
                        )}
                        {post.author_id !== currentUser?.id && (
                          <button
                            type="button"
                            onClick={() => toggleFollow(post.author_id)}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer flex items-center gap-1 ${
                              isFollowing
                                ? 'bg-teal-50 border-teal-200 text-teal-800'
                                : 'bg-[#FAF6EE] border-[#E6DFD2] text-[#5A6478]'
                            }`}
                          >
                            {isFollowing ? (
                              <>
                                <UserCheck className="h-3 w-3" /> Following
                              </>
                            ) : (
                              <>
                                <UserPlus className="h-3 w-3" /> Follow
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    <p className="text-sm text-[#1E2433] font-medium whitespace-pre-line">
                      {post.content}
                    </p>

                    {/* Open Bowling Plan Card */}
                    {post.post_type === 'open_plan' && post.plan_starts_at && (
                      <div className="p-3.5 rounded-2xl bg-teal-50/70 border-2 border-teal-200 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="text-xs font-display font-bold text-[#1E2433]">
                              {new Date(post.plan_starts_at).toLocaleString([], {
                                weekday: 'short',
                                month: 'short',
                                day: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </div>
                            <div className="text-xs text-[#5A6478] font-semibold flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5 text-teal-600" />
                              {post.plan_alley || 'Metro Lanes'}
                              {post.plan_spots ? ` • ${planRsvps.length}/${post.plan_spots} bowlers` : ''}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => togglePlanRsvp(post.id)}
                              className={`px-3 py-1.5 rounded-xl text-xs font-bold border-2 cursor-pointer transition ${
                                joinedPlan
                                  ? 'bg-emerald-500 border-emerald-600 text-white'
                                  : 'bg-white border-teal-300 text-teal-800 hover:bg-teal-100'
                              }`}
                            >
                              {joinedPlan ? '✓ +1 Going!' : '+1 Join Session'} ({planRsvps.length})
                            </button>
                            {joinedPlan && (
                              <AddToCalendarButton
                                compact
                                entityType="open_plan"
                                entityId={post.id}
                                title={`Bowling with ${author?.display_name ?? 'Clubmates'}`}
                                location={post.plan_alley || 'Metro Lanes'}
                                description={post.content}
                                startsAtIso={post.plan_starts_at}
                              />
                            )}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Hyped Match Watch RSVP */}
                    {post.post_type === 'hype_match' && (
                      <div className="p-3 rounded-2xl bg-rose-50/70 border-2 border-rose-200 flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => togglePlanRsvp(post.id)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border-2 cursor-pointer ${
                            joinedPlan
                              ? 'bg-rose-500 border-rose-600 text-white'
                              : 'bg-white border-rose-200 text-rose-700 hover:bg-rose-100'
                          }`}
                        >
                          {joinedPlan ? '👀 Counting You In!' : "👀 I'll Be Watching"} ({planRsvps.length})
                        </button>
                        {post.related_match_id && (() => {
                          const hm = state.matches.find((m) => m.id === post.related_match_id);
                          if (!hm?.scheduled_at) return null;
                          return (
                            <AddToCalendarButton
                              compact
                              entityType="match"
                              entityId={hm.id}
                              title={post.hype_label || 'Featured Bowling Match'}
                              location={hm.alley_name || 'Metro Lanes'}
                              startsAtIso={hm.scheduled_at}
                            />
                          );
                        })()}
                      </div>
                    )}

                    {post.image_url && (
                      <img
                        src={post.image_url}
                        alt="Post attachment"
                        className="w-full rounded-2xl border-2 border-[#E6DFD2] object-cover max-h-80"
                      />
                    )}

                    {post.video_url && (
                      <video
                        src={post.video_url}
                        controls
                        className="w-full rounded-2xl border-2 border-[#E6DFD2] max-h-80 bg-black"
                      />
                    )}

                    {ytId && (
                      <div className="aspect-video rounded-2xl overflow-hidden border-2 border-[#E6DFD2]">
                        <iframe
                          title="YouTube video"
                          src={`https://www.youtube-nocookie.com/embed/${ytId}`}
                          className="w-full h-full"
                          allowFullScreen
                        />
                      </div>
                    )}

                    {/* Bowling Reaction Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#EFE7DA]">
                      <div className="flex flex-wrap gap-1.5">
                        {REACTIONS.map((r) => {
                          const count = postReactions.filter((pr) => pr.reaction === r.id).length;
                          const active = myReaction === r.id;
                          return (
                            <button
                              key={r.id}
                              type="button"
                              onClick={() => setFeedReaction(post.id, r.id)}
                              className={`px-2.5 py-1 rounded-full text-xs font-bold border cursor-pointer transition ${
                                active
                                  ? 'bg-teal-50 border-teal-400 text-teal-900'
                                  : 'bg-[#FAF6EE] border-[#E6DFD2] text-[#5A6478] hover:border-teal-300'
                              }`}
                              title={r.label}
                            >
                              {r.emoji} {count > 0 ? count : ''}
                            </button>
                          );
                        })}
                      </div>
                      <span className="text-xs font-bold text-[#5A6478] flex items-center gap-1">
                        <MessageCircle className="h-3.5 w-3.5" /> {comments.length}
                      </span>
                    </div>

                    {/* Comments */}
                    {comments.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        {comments.map((c) => {
                          const commentAuthor = getProfile(c.author_id);
                          const isHighlighted = highlightedCommentId === c.id;
                          return (
                            <div
                              key={c.id}
                              id={`comment-${c.id}`}
                              className={`px-3 py-2 rounded-xl text-xs flex items-baseline justify-between gap-2 transition ${
                                isHighlighted
                                  ? 'bg-teal-50 ring-2 ring-teal-400'
                                  : 'bg-[#FAF6EE]'
                              }`}
                            >
                              <div className="flex flex-wrap items-baseline gap-1.5 min-w-0">
                                <BowlerLink
                                  profile={commentAuthor}
                                  playerId={c.author_id}
                                  showAvatar={false}
                                />
                                <MentionText
                                  content={c.content}
                                  profiles={state.profiles}
                                  currentUserId={currentUser?.id}
                                  className="text-[#1E2433] break-words"
                                />
                              </div>
                              {commentAuthor && commentAuthor.id !== currentUser?.id && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const tagPrefix = `@${commentAuthor.display_name} `;
                                    setCommentInputs((prev) => {
                                      const existing = prev[post.id] || '';
                                      if (existing.includes(tagPrefix.trim())) return prev;
                                      const next = existing
                                        ? `${existing.trimEnd()} ${tagPrefix}`
                                        : tagPrefix;
                                      return { ...prev, [post.id]: next };
                                    });
                                    requestAnimationFrame(() => {
                                      const el = commentInputRefs.current[post.id];
                                      if (el) {
                                        el.focus();
                                        const len = el.value.length;
                                        el.setSelectionRange(len, len);
                                      }
                                    });
                                  }}
                                  className="text-[10px] font-bold text-[#7D8799] hover:text-teal-700 shrink-0 cursor-pointer"
                                >
                                  Reply
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const text = commentInputs[post.id] || '';
                        if (!text.trim()) return;
                        await addComment(post.id, text);
                        setCommentInputs((prev) => ({ ...prev, [post.id]: '' }));
                      }}
                      className="flex gap-2"
                    >
                      <MentionCommentInput
                        value={commentInputs[post.id] || ''}
                        onChange={(val) =>
                          setCommentInputs((prev) => ({ ...prev, [post.id]: val }))
                        }
                        profiles={state.profiles}
                        currentUserId={currentUser?.id}
                        inputRef={{
                          get current() {
                            return commentInputRefs.current[post.id] ?? null;
                          },
                          set current(el: HTMLInputElement | null) {
                            commentInputRefs.current[post.id] = el;
                          },
                        }}
                      />
                      <button
                        type="submit"
                        className="px-3 py-1.5 rounded-xl bg-teal-500 text-white text-xs font-bold cursor-pointer shrink-0"
                      >
                        Send
                      </button>
                    </form>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      ) : (
        /* INVITES & IN-PERSON MATCHES TAB */
        <div className="space-y-4">
          {state.challenges.length === 0 ? (
            <div className="alley-card p-8 text-center text-xs text-[#5A6478]">
              No practice or competitive match invites yet. Send one above!
            </div>
          ) : (
            state.challenges.map((c) => {
              const challenger = getProfile(c.challenger_id);
              const opponent = getProfile(c.opponent_id);
              const isPractice = c.challenge_mode === 'practice';
              const isInvolved =
                currentUser &&
                (c.challenger_id === currentUser.id ||
                  c.opponent_id === currentUser.id ||
                  c.opponent_id === null);
              const otherId =
                currentUser?.id === c.challenger_id ? c.opponent_id : c.challenger_id;
              const waitingOnMe =
                c.status === 'pending' &&
                currentUser &&
                ((c.counter_proposed_by && c.counter_proposed_by !== currentUser.id && (c.challenger_id === currentUser.id || c.opponent_id === currentUser.id)) ||
                  (!c.counter_proposed_by && (c.opponent_id === currentUser.id || c.opponent_id === null) && c.challenger_id !== currentUser.id));

              const effectiveTime = c.counter_proposed_at ?? c.proposed_at;
              const effectiveAlley = c.counter_alley_name ?? c.alley_name;

              return (
                <div key={c.id} className="alley-card p-4 sm:p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase flex items-center gap-1 ${
                          isPractice
                            ? 'bg-sky-100 text-sky-800'
                            : 'bg-teal-100 text-teal-800'
                        }`}
                      >
                        {isPractice ? (
                          <>
                            <Sparkles className="h-3 w-3" /> Practice Invite
                          </>
                        ) : (
                          <>
                            <ShieldCheck className="h-3 w-3" /> Official Competitive Match
                          </>
                        )}
                      </span>
                      <span className="text-[11px] font-bold text-[#5A6478]">
                        {c.games_count} games • {effectiveAlley}
                      </span>
                    </div>

                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold capitalize ${
                        c.status === 'completed'
                          ? 'bg-emerald-100 text-emerald-800'
                          : c.status === 'accepted'
                            ? 'bg-teal-100 text-teal-800'
                            : c.status === 'declined'
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {c.status}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <BowlerLink profile={challenger} playerId={c.challenger_id} />
                      <span className="font-display font-bold text-[#5A6478]">vs</span>
                      {c.opponent_id ? (
                        <BowlerLink profile={opponent} playerId={c.opponent_id} />
                      ) : (
                        <span className="font-bold text-teal-700">Open Club Invite</span>
                      )}
                    </div>

                    {otherId && <HeadToHeadBadge opponentId={otherId} />}
                  </div>

                  <div className="text-xs text-[#5A6478] font-medium flex flex-wrap gap-3">
                    <span>
                      📅{' '}
                      {new Date(effectiveTime).toLocaleString([], {
                        weekday: 'short',
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                    {c.stakes && <span>🏆 {c.stakes}</span>}
                    {!isPractice && (
                      <span className="text-teal-700 font-bold">
                        Counts toward Handicap & Official Stats
                      </span>
                    )}
                  </div>

                  {/* Pending Actions */}
                  {waitingOnMe && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => respondChallenge(c.id, true)}
                        className="px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Check className="h-3.5 w-3.5" /> Accept
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCounterId(c.id);
                          setCounterAlley(effectiveAlley);
                          const d = new Date(effectiveTime);
                          const pad = (n: number) => String(n).padStart(2, '0');
                          setCounterAt(
                            `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`,
                          );
                        }}
                        className="px-3 py-1.5 rounded-xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-xs font-bold text-[#1E2433] flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className="h-3 w-3" /> Counter-Propose
                      </button>
                      <button
                        type="button"
                        onClick={() => respondChallenge(c.id, false)}
                        className="px-3 py-1.5 rounded-xl bg-white border-2 border-rose-200 text-rose-600 text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" /> Decline
                      </button>
                    </div>
                  )}

                  {counterId === c.id && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        await counterChallenge(c.id, new Date(counterAt).toISOString(), counterAlley);
                        setCounterId(null);
                      }}
                      className="p-3 rounded-2xl bg-[#FAF6EE] border-2 border-teal-200 flex flex-wrap items-end gap-2"
                    >
                      <input
                        type="datetime-local"
                        required
                        value={counterAt}
                        onChange={(e) => setCounterAt(e.target.value)}
                        className="px-3 py-1.5 rounded-xl bg-white border border-[#E6DFD2] text-xs font-semibold"
                      />
                      <input
                        type="text"
                        required
                        value={counterAlley}
                        onChange={(e) => setCounterAlley(e.target.value)}
                        className="px-3 py-1.5 rounded-xl bg-white border border-[#E6DFD2] text-xs font-semibold"
                      />
                      <button
                        type="submit"
                        className="px-3 py-1.5 rounded-xl alley-btn-primary text-xs font-bold cursor-pointer"
                      >
                        Send Counter
                      </button>
                    </form>
                  )}

                  {/* Accepted: Add to Calendar + Record Result */}
                  {c.status === 'accepted' && isInvolved && (
                    <div className="space-y-2.5 pt-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <AddToCalendarButton
                          compact
                          entityType="challenge"
                          entityId={c.id}
                          title={`${isPractice ? 'Practice' : 'Official Match'}: ${challenger?.display_name ?? ''} vs ${opponent?.display_name ?? ''}`}
                          location={effectiveAlley}
                          description={c.stakes}
                          startsAtIso={effectiveTime}
                        />
                        {c.score_status !== 'pending_confirmation' && (
                          <button
                            type="button"
                            onClick={() => setCompletingId(completingId === c.id ? null : c.id)}
                            className="px-3 py-1.5 rounded-xl alley-btn-primary text-xs font-bold cursor-pointer"
                          >
                            Log Final Score
                          </button>
                        )}
                      </div>

                      {c.score_status === 'pending_confirmation' && (
                        <div className="p-3 rounded-2xl bg-amber-50 border-2 border-amber-200 flex flex-wrap items-center justify-between gap-2">
                          <div className="text-xs font-bold text-amber-900">
                            Submitted: {challenger?.display_name} ({c.challenger_score}) vs{' '}
                            {opponent?.display_name} ({c.opponent_score})
                          </div>
                          {c.submitted_by !== currentUser?.id ? (
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => confirmChallengeScores(c.id)}
                                className="px-3 py-1 rounded-xl bg-emerald-500 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" /> Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => disputeChallengeScores(c.id)}
                                className="px-2.5 py-1 rounded-xl bg-white border border-rose-200 text-rose-600 text-xs font-bold flex items-center gap-1 cursor-pointer"
                              >
                                <Flag className="h-3.5 w-3.5" /> Flag
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] font-bold text-amber-700">
                              Awaiting opponent confirmation
                            </span>
                          )}
                        </div>
                      )}

                      {completingId === c.id && (
                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            await completeChallenge(c.id, cScore, oScore);
                            setCompletingId(null);
                          }}
                          className="p-3 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] flex flex-wrap items-end gap-3"
                        >
                          <div>
                            <label className="block text-[10px] font-bold text-[#5A6478]">
                              {challenger?.display_name} Pins
                            </label>
                            <input
                              type="number"
                              value={cScore}
                              onChange={(e) => setCScore(Number(e.target.value))}
                              className="w-24 px-2.5 py-1.5 rounded-xl bg-white border border-[#E6DFD2] text-xs font-bold"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-[#5A6478]">
                              {opponent?.display_name ?? 'Opponent'} Pins
                            </label>
                            <input
                              type="number"
                              value={oScore}
                              onChange={(e) => setOScore(Number(e.target.value))}
                              className="w-24 px-2.5 py-1.5 rounded-xl bg-white border border-[#E6DFD2] text-xs font-bold"
                            />
                          </div>
                          <button
                            type="submit"
                            className="px-4 py-1.5 rounded-xl alley-btn-primary text-xs font-bold cursor-pointer"
                          >
                            Submit Result
                          </button>
                        </form>
                      )}
                    </div>
                  )}

                  {c.status === 'completed' && (
                    <div className="p-3 rounded-2xl bg-emerald-50/70 border border-emerald-200 flex items-center justify-between text-xs font-bold text-[#1E2433] tabular-nums">
                      <span>
                        Final: {challenger?.display_name} {c.challenger_score} – {c.opponent_score}{' '}
                        {opponent?.display_name}
                      </span>
                      <span className="text-emerald-700 flex items-center gap-1">
                        <Trophy className="h-3.5 w-3.5" />
                        Winner: {getProfile(c.winner_id)?.display_name ?? 'Tie'}
                      </span>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      <InviteMatchModal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        defaultMode={inviteMode}
      />
    </div>
  );
};
