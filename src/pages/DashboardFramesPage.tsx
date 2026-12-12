import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  Copy,
  ExternalLink,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ProtectedGate } from '../components/ProtectedGate.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import {
  deleteCreatorFrame,
  fetchCreatorFrames,
  updateCreatorFrame,
  uploadFrameImage,
} from '../lib/api.ts';
import type { CreatorFrame } from '../types.ts';
import { ImageWithFallback } from '../components/ImageWithFallback.tsx';

export function DashboardFramesPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [frames, setFrames] = useState<CreatorFrame[]>([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'published' | 'draft'>('all');
  const [sortBy, setSortBy] = useState<'recent' | 'views' | 'downloads'>('recent');
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Edit modal state
  const [editingFrame, setEditingFrame] = useState<CreatorFrame | null>(null);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editPublished, setEditPublished] = useState(true);
  const [replacementPng, setReplacementPng] = useState<{
    dataUrl: string;
    width: number;
    height: number;
  } | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const replaceInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    document.title = 'My Frames — NodeFrame';
  }, []);

  const loadFrames = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const rows = await fetchCreatorFrames(search);
      setFrames(rows);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load frames.', 'error');
    } finally {
      setLoading(false);
    }
  }, [user, search, showToast]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadFrames();
    }, 150);
    return () => window.clearTimeout(timer);
  }, [loadFrames]);

  const openEditModal = (frame: CreatorFrame) => {
    setEditingFrame(frame);
    setEditName(frame.name);
    setEditDescription(frame.description);
    setEditPublished(frame.isPublished);
    setReplacementPng(null);
  };

  const handleReplaceFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== 'image/png') {
      showToast('Replacement frame must be a PNG file.', 'error');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast('PNG file must be 5 MB or smaller.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const dataUrl = reader.result;
      const img = new Image();
      img.onload = () => {
        setReplacementPng({
          dataUrl,
          width: img.naturalWidth,
          height: img.naturalHeight,
        });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingFrame) return;
    setSavingEdit(true);
    try {
      let imagePayload: { imageUrl?: string; width?: number; height?: number } = {};
      if (replacementPng) {
        const uploaded = await uploadFrameImage(replacementPng.dataUrl);
        imagePayload = {
          imageUrl: uploaded.imageUrl,
          width: uploaded.width,
          height: uploaded.height,
        };
      }
      const updated = await updateCreatorFrame(editingFrame.id, {
        name: editName.trim(),
        description: editDescription.trim(),
        isPublished: editPublished,
        ...imagePayload,
      });
      setFrames((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
      setEditingFrame(null);
      showToast('Frame updated.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update frame.', 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (frame: CreatorFrame) => {
    if (!window.confirm(`Delete "${frame.name}"? This also removes it from any collections.`)) {
      return;
    }
    try {
      await deleteCreatorFrame(frame.id);
      setFrames((prev) => prev.filter((f) => f.id !== frame.id));
      showToast('Frame deleted.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delete failed.', 'error');
    }
  };

  const handleCopy = async (frame: CreatorFrame) => {
    const url = `${window.location.origin}/frame/${frame.slug}`;
    await navigator.clipboard.writeText(url);
    setCopiedId(frame.id);
    showToast('Public frame link copied.');
    window.setTimeout(() => setCopiedId(null), 1800);
  };

  const visibleFrames = frames
    .filter((f) => {
      if (filter === 'published') return f.isPublished;
      if (filter === 'draft') return !f.isPublished;
      return true;
    })
    .sort((a, b) => {
      if (sortBy === 'views') return b.viewCount - a.viewCount;
      if (sortBy === 'downloads') return b.downloadCount - a.downloadCount;
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });

  return (
    <ProtectedGate
      title="My Frames"
      description="Sign in to view, edit, and monitor engagement for your uploaded avatar frames."
    >
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-white">My Frames</h1>
            <p className="mt-1.5 text-sm text-[#C5D2E8]">
              Track frame views and downloads, swap transparent PNG overlays, or copy shareable URLs.
            </p>
          </div>
          <Link
            to="/create"
            className="inline-flex items-center gap-2 rounded-md bg-white px-4 py-2.5 text-sm font-semibold text-[#0C0F14] hover:bg-[#EAF1FF] whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            Create Frame
          </Link>
        </div>

        {/* Search, Filter & Sort Toolbar */}
        <div className="mt-8 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-1 self-start rounded-lg bg-[#0C0F14] p-1">
            {(['all', 'published', 'draft'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`rounded-md px-3.5 py-1.5 text-xs font-medium capitalize transition-colors ${
                  filter === tab
                    ? 'bg-[#203D6D] text-white'
                    : 'text-[#C5D2E8] hover:text-white'
                }`}
              >
                {tab === 'draft' ? 'Drafts' : tab}
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <select
              aria-label="Sort frames"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'recent' | 'views' | 'downloads')}
              className="rounded-lg border border-[#3B5C92] bg-[#172F57] px-3 py-2 text-xs font-medium text-white focus:border-[#91B3F5] focus:outline-none"
            >
              <option value="recent">Sort: Most Recent</option>
              <option value="views">Sort: Most Viewed</option>
              <option value="downloads">Sort: Most Downloaded</option>
            </select>

            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#91B3F5]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search your frames..."
                className="w-full rounded-lg border border-[#3B5C92] bg-[#172F57] py-2 pl-10 pr-4 text-sm text-white placeholder-[#9BB0D4] focus:border-[#91B3F5] focus:outline-none"
              />
            </div>
          </div>
        </div>

        {loading ? (
          <div className="mt-6 space-y-3">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-24 animate-pulse rounded-xl border border-[#314E7E] bg-[#172F57]"
              />
            ))}
          </div>
        ) : visibleFrames.length === 0 ? (
          <div className="mt-8 rounded-xl border border-[#314E7E] bg-[#172F57] p-12 text-center">
            <p className="text-base font-semibold text-white">No frames found</p>
            <p className="mt-1 text-sm text-[#C5D2E8]">
              Upload a transparent PNG frame to share it with your audience.
            </p>
            <Link
              to="/create"
              className="mt-5 inline-flex items-center gap-2 rounded-md bg-white px-4 py-2 text-sm font-semibold text-[#0C0F14] hover:bg-[#EAF1FF]"
            >
              Create Your First Frame
            </Link>
          </div>
        ) : (
          <div className="mt-6 space-y-4">
            {visibleFrames.map((frame) => {
              const rate =
                frame.viewCount > 0
                  ? `${Math.round((frame.downloadCount / frame.viewCount) * 1000) / 10}%`
                  : '—';

              return (
                <div
                  key={frame.id}
                  className="flex flex-col gap-4 rounded-xl border border-[#314E7E] bg-[#172F57] p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-white/10 alpha-checkerboard p-1">
                      <ImageWithFallback
                        src={frame.imageUrl}
                        alt={frame.name}
                        className="h-full w-full object-contain"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#91B3F5]">
                        <span>{frame.isPublished ? 'Published' : 'Draft'}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular text-[#C5D2E8]">
                          /frame/{frame.slug}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular text-[#9BB0D4]">
                          {frame.width}×{frame.height}
                        </span>
                      </div>
                      <h2 className="mt-1 truncate text-base font-bold text-white">
                        {frame.name}
                      </h2>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#C5D2E8] tabular-nums">
                        <span>
                          <strong className="font-semibold text-white">
                            {frame.viewCount.toLocaleString()}
                          </strong>{' '}
                          {frame.viewCount === 1 ? 'view' : 'views'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          <strong className="font-semibold text-[#91B3F5]">
                            {frame.downloadCount.toLocaleString()}
                          </strong>{' '}
                          {frame.downloadCount === 1 ? 'download' : 'downloads'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#9BB0D4]">{rate} download rate</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopy(frame)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#3B5C92] bg-[#203D6D] px-3 py-2 text-xs font-medium text-white hover:bg-[#294E8A]"
                    >
                      {copiedId === frame.id ? (
                        <Check className="h-3.5 w-3.5 text-emerald-300" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      Copy URL
                    </button>
                    {frame.isPublished && (
                      <Link
                        to={`/frame/${frame.slug}`}
                        className="inline-flex items-center gap-1.5 rounded-md border border-[#3B5C92] bg-[#203D6D] px-3 py-2 text-xs font-medium text-white hover:bg-[#294E8A]"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Preview
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => openEditModal(frame)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#3B5C92] bg-[#203D6D] px-3 py-2 text-xs font-medium text-white hover:bg-[#294E8A]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(frame)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-red-400/30 bg-red-950/30 px-3 py-2 text-xs font-medium text-red-200 hover:bg-red-950/60"
                      aria-label={`Delete ${frame.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Edit Frame Modal */}
      {editingFrame && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
        >
          <div className="w-full max-w-lg rounded-xl border border-[#3B5C92] bg-[#172F57] p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">Edit Frame</h2>
              <button
                type="button"
                onClick={() => setEditingFrame(null)}
                className="rounded p-1 text-[#C5D2E8] hover:bg-white/10 hover:text-white"
                aria-label="Close modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="mt-5 space-y-4">
              <div className="flex items-center gap-4">
                <div className="h-20 w-20 shrink-0 overflow-hidden rounded-lg border border-white/10 alpha-checkerboard p-1.5">
                  <img
                    src={replacementPng ? replacementPng.dataUrl : editingFrame.imageUrl}
                    alt={editingFrame.name}
                    className="h-full w-full object-contain"
                  />
                </div>
                <div>
                  <input
                    ref={replaceInputRef}
                    type="file"
                    accept="image/png"
                    onChange={handleReplaceFile}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => replaceInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#47689E] bg-[#203D6D] px-3 py-2 text-xs font-semibold text-white hover:bg-[#294E8A]"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Replace PNG Image
                  </button>
                  <p className="mt-1.5 text-xs text-[#C5D2E8]">
                    {replacementPng
                      ? `New image: ${replacementPng.width}×${replacementPng.height} px`
                      : `Current: ${editingFrame.width}×${editingFrame.height} px`}
                  </p>
                </div>
              </div>

              <div>
                <label htmlFor="edit-frame-name" className="block text-xs font-semibold text-[#C5D2E8]">
                  Frame Name
                </label>
                <input
                  id="edit-frame-name"
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-[#3B5C92] bg-[#0C0F14]/70 px-3.5 py-2 text-sm text-white focus:border-[#91B3F5] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="edit-frame-desc" className="block text-xs font-semibold text-[#C5D2E8]">
                  Description
                </label>
                <textarea
                  id="edit-frame-desc"
                  rows={3}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-[#3B5C92] bg-[#0C0F14]/70 px-3.5 py-2 text-sm text-white focus:border-[#91B3F5] focus:outline-none"
                />
              </div>

              <label className="flex cursor-pointer items-center justify-between rounded-lg border border-white/10 bg-[#203D6D]/50 px-3.5 py-2.5">
                <span className="text-sm font-medium text-white">Published publicly</span>
                <input
                  type="checkbox"
                  checked={editPublished}
                  onChange={(e) => setEditPublished(e.target.checked)}
                  className="h-4 w-4 accent-[#91B3F5]"
                />
              </label>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingFrame(null)}
                  className="rounded-md border border-[#47689E] px-4 py-2 text-xs font-semibold text-[#C5D2E8] hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="rounded-md bg-white px-4 py-2 text-xs font-semibold text-[#0C0F14] hover:bg-[#EAF1FF] disabled:opacity-50"
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </ProtectedGate>
  );
}
