import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  ExternalLink,
  GripVertical,
  Layers,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ProtectedGate } from '../components/ProtectedGate.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import {
  createCreatorCollection,
  deleteCreatorCollection,
  fetchCreatorCollectionDetail,
  fetchCreatorCollections,
  fetchCreatorFrames,
  fetchPublicFrames,
  setCreatorCollectionFrames,
  updateCreatorCollection,
  uploadCoverImage,
} from '../lib/api.ts';
import { slugify } from '../lib/slug.ts';
import type { CreatorCollection, CreatorFrame, PublicFrame } from '../types.ts';
import { ImageWithFallback } from '../components/ImageWithFallback.tsx';

type SelectableFrame = {
  id: string;
  name: string;
  slug: string;
  imageUrl: string;
  isPublished?: boolean;
};

export function DashboardCollectionsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [collections, setCollections] = useState<CreatorCollection[]>([]);
  const [availableFrames, setAvailableFrames] = useState<SelectableFrame[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Create Modal State
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newSlug, setNewSlug] = useState('');
  const [newSlugTouched, setNewSlugTouched] = useState(false);
  const [newDesc, setNewDesc] = useState('');
  const [newPublished, setNewPublished] = useState(true);
  const [newCoverDataUrl, setNewCoverDataUrl] = useState<string | null>(null);
  const [newSelectedFrameIds, setNewSelectedFrameIds] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);
  const createCoverRef = useRef<HTMLInputElement>(null);

  // Edit / Manage Collection Modal State
  const [managingId, setManagingId] = useState<string | null>(null);
  const [manageLoading, setManageLoading] = useState(false);
  const [editName, setEditName] = useState('');
  const [editSlug, setEditSlug] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editPublished, setEditPublished] = useState(true);
  const [editCoverUrl, setEditCoverUrl] = useState<string | null>(null);
  const [editPendingCoverDataUrl, setEditPendingCoverDataUrl] = useState<string | null>(null);
  const [orderedFrameIds, setOrderedFrameIds] = useState<string[]>([]);
  const [savingManage, setSavingManage] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const editCoverRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    document.title = 'My Collections — NodeFrame';
  }, []);

  const loadAll = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [cols, myFrames, pubFrames] = await Promise.all([
        fetchCreatorCollections(),
        fetchCreatorFrames(),
        fetchPublicFrames(),
      ]);
      setCollections(cols);

      const merged = new Map<string, SelectableFrame>();
      myFrames.forEach((f: CreatorFrame) =>
        merged.set(f.id, {
          id: f.id,
          name: f.name,
          slug: f.slug,
          imageUrl: f.imageUrl,
          isPublished: f.isPublished,
        }),
      );
      pubFrames.forEach((f: PublicFrame) => {
        if (!merged.has(f.id)) {
          merged.set(f.id, {
            id: f.id,
            name: f.name,
            slug: f.slug,
            imageUrl: f.imageUrl,
            isPublished: true,
          });
        }
      });
      setAvailableFrames(Array.from(merged.values()));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load collections.', 'error');
    } finally {
      setLoading(false);
    }
  }, [user, showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCoverPick = (
    e: ChangeEvent<HTMLInputElement>,
    onLoad: (dataUrl: string) => void,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      showToast('Cover image must be PNG, JPEG, or WebP.', 'error');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast('Cover image must be 5 MB or smaller.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onLoad(reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleOpenCreate = () => {
    setNewName('');
    setNewSlug('');
    setNewSlugTouched(false);
    setNewDesc('');
    setNewPublished(true);
    setNewCoverDataUrl(null);
    setNewSelectedFrameIds([]);
    setCreateOpen(true);
  };

  const handleCreateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (newName.trim().length < 2) {
      showToast('Enter a collection name (at least 2 characters).', 'error');
      return;
    }
    setCreating(true);
    try {
      let coverImageUrl: string | null = null;
      if (newCoverDataUrl) {
        const uploaded = await uploadCoverImage(newCoverDataUrl);
        coverImageUrl = uploaded.imageUrl;
      }
      await createCreatorCollection({
        name: newName.trim(),
        slug: newSlug.trim() || undefined,
        description: newDesc.trim(),
        coverImageUrl,
        isPublished: newPublished,
        frameIds: newSelectedFrameIds,
      });
      setCreateOpen(false);
      showToast('Collection created.');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create collection.', 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleOpenManage = async (colId: string) => {
    setManagingId(colId);
    setManageLoading(true);
    setEditPendingCoverDataUrl(null);
    try {
      const detail = await fetchCreatorCollectionDetail(colId);
      setEditName(detail.name);
      setEditSlug(detail.slug);
      setEditDesc(detail.description);
      setEditPublished(detail.isPublished);
      setEditCoverUrl(detail.coverImageUrl);
      setOrderedFrameIds(detail.frames.map((f) => f.id));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not load collection.', 'error');
      setManagingId(null);
    } finally {
      setManageLoading(false);
    }
  };

  const moveFrame = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= orderedFrameIds.length) return;
    setOrderedFrameIds((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const handleDropReorder = (dropIndex: number) => {
    if (dragIndex === null || dragIndex === dropIndex) return;
    setOrderedFrameIds((prev) => {
      const next = [...prev];
      const [moved] = next.splice(dragIndex, 1);
      next.splice(dropIndex, 0, moved);
      return next;
    });
    setDragIndex(null);
  };

  const handleSaveManage = async (e: FormEvent) => {
    e.preventDefault();
    if (!managingId) return;
    setSavingManage(true);
    try {
      let nextCoverUrl = editCoverUrl;
      if (editPendingCoverDataUrl) {
        const uploaded = await uploadCoverImage(editPendingCoverDataUrl);
        nextCoverUrl = uploaded.imageUrl;
      }
      await updateCreatorCollection(managingId, {
        name: editName.trim(),
        slug: editSlug.trim(),
        description: editDesc.trim(),
        coverImageUrl: nextCoverUrl,
        isPublished: editPublished,
      });
      await setCreatorCollectionFrames(managingId, orderedFrameIds);
      setManagingId(null);
      showToast('Collection updated.');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save collection.', 'error');
    } finally {
      setSavingManage(false);
    }
  };

  const handleDeleteCollection = async (col: CreatorCollection) => {
    if (
      !window.confirm(
        `Delete collection "${col.name}"? All individual frames inside it will remain intact.`,
      )
    ) {
      return;
    }
    try {
      await deleteCreatorCollection(col.id);
      setCollections((prev) => prev.filter((c) => c.id !== col.id));
      showToast('Collection deleted. Your individual frames remain intact.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete collection.', 'error');
    }
  };

  const handleCopyUrl = async (col: CreatorCollection) => {
    const url = `${window.location.origin}/collections/${col.slug}`;
    await navigator.clipboard.writeText(url);
    setCopiedId(col.id);
    showToast('Collection URL copied.');
    window.setTimeout(() => setCopiedId(null), 1800);
  };

  const frameLookup = new Map(availableFrames.map((f) => [f.id, f]));

  return (
    <ProtectedGate
      title="My Collections"
      description="Sign in to group frames into themed collections, reorder galleries, and share a single event link."
    >
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-white">My Collections</h1>
            <p className="mt-1.5 text-sm text-[#C5D2E8]">
              Organize multiple frames under one public link. Deleting a collection keeps its frames intact.
            </p>
          </div>
          <button
            type="button"
            onClick={handleOpenCreate}
            className="inline-flex items-center gap-2 rounded-md bg-white px-4 py-2.5 text-sm font-semibold text-[#0C0F14] hover:bg-[#EAF1FF] whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            New Collection
          </button>
        </div>

        {loading ? (
          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
            {[0, 1].map((i) => (
              <div
                key={i}
                className="h-56 animate-pulse rounded-xl border border-[#314E7E] bg-[#172F57]"
              />
            ))}
          </div>
        ) : collections.length === 0 ? (
          <div className="mt-8 rounded-xl border border-[#314E7E] bg-[#172F57] p-12 text-center">
            <Layers className="mx-auto h-8 w-8 text-[#91B3F5]" />
            <p className="mt-3 text-base font-semibold text-white">No collections yet</p>
            <p className="mt-1 text-sm text-[#C5D2E8]">
              Create a collection to share multiple event or campaign frames from one URL.
            </p>
            <button
              type="button"
              onClick={handleOpenCreate}
              className="mt-5 inline-flex items-center gap-2 rounded-md bg-white px-4 py-2 text-sm font-semibold text-[#0C0F14] hover:bg-[#EAF1FF]"
            >
              Create First Collection
            </button>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
            {collections.map((col) => (
              <div
                key={col.id}
                className="flex flex-col overflow-hidden rounded-xl border border-[#314E7E] bg-[#172F57]"
              >
                <div className="aspect-video w-full border-b border-white/10">
                  <ImageWithFallback
                    src={col.coverImageUrl}
                    alt={`${col.name} cover`}
                    fallbackLabel={col.name}
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#91B3F5] tabular-nums">
                    <span>{col.isPublished ? 'Published' : 'Draft'}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {col.frameCount} {col.frameCount === 1 ? 'frame' : 'frames'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular text-[#C5D2E8]">
                      /collections/{col.slug}
                    </span>
                  </div>
                  <h2 className="mt-2 text-lg font-bold text-white">{col.name}</h2>
                  <p className="mt-1 line-clamp-2 flex-1 text-sm text-[#C5D2E8]">
                    {col.description || 'No description added.'}
                  </p>

                  <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
                    <button
                      type="button"
                      onClick={() => handleOpenManage(col.id)}
                      className="inline-flex items-center gap-1.5 rounded-md bg-white px-3 py-2 text-xs font-semibold text-[#0C0F14] hover:bg-[#EAF1FF]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Manage &amp; Order
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopyUrl(col)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#3B5C92] bg-[#203D6D] px-3 py-2 text-xs font-medium text-white hover:bg-[#294E8A]"
                    >
                      {copiedId === col.id ? (
                        <Check className="h-3.5 w-3.5 text-emerald-300" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      Copy URL
                    </button>
                    {col.isPublished && (
                      <Link
                        to={`/collections/${col.slug}`}
                        className="inline-flex items-center gap-1.5 rounded-md border border-[#3B5C92] bg-[#203D6D] px-3 py-2 text-xs font-medium text-white hover:bg-[#294E8A]"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Preview
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteCollection(col)}
                      className="ml-auto inline-flex items-center gap-1.5 rounded-md border border-red-400/30 bg-red-950/30 px-3 py-2 text-xs font-medium text-red-200 hover:bg-red-950/60"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Create Collection Modal */}
      {createOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[#3B5C92] bg-[#172F57] p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-white">Create Collection</h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded p-1 text-[#C5D2E8] hover:bg-white/10 hover:text-white"
                aria-label="Close modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="new-col-name" className="block text-xs font-semibold text-[#C5D2E8]">
                    Collection Name
                  </label>
                  <input
                    id="new-col-name"
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNewName(val);
                      if (!newSlugTouched) setNewSlug(val ? slugify(val) : '');
                    }}
                    placeholder="e.g. PAIC 2026 Frames"
                    className="mt-1.5 w-full rounded-lg border border-[#3B5C92] bg-[#0C0F14]/70 px-3.5 py-2 text-sm text-white focus:border-[#91B3F5] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="new-col-slug" className="block text-xs font-semibold text-[#C5D2E8]">
                    Public Slug
                  </label>
                  <input
                    id="new-col-slug"
                    type="text"
                    value={newSlug}
                    onChange={(e) => {
                      setNewSlugTouched(true);
                      setNewSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''));
                    }}
                    placeholder="paic-2026"
                    className="mt-1.5 w-full rounded-lg border border-[#3B5C92] bg-[#0C0F14]/70 px-3.5 py-2 font-mono-tabular text-sm text-white focus:border-[#91B3F5] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="new-col-desc" className="block text-xs font-semibold text-[#C5D2E8]">
                  Description
                </label>
                <textarea
                  id="new-col-desc"
                  rows={2}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Describe the event or campaign for this collection..."
                  className="mt-1.5 w-full rounded-lg border border-[#3B5C92] bg-[#0C0F14]/70 px-3.5 py-2 text-sm text-white focus:border-[#91B3F5] focus:outline-none"
                />
              </div>

              <div>
                <span className="block text-xs font-semibold text-[#C5D2E8]">
                  Cover Image <span className="font-normal text-[#9BB0D4]">(optional)</span>
                </span>
                <input
                  ref={createCoverRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => handleCoverPick(e, setNewCoverDataUrl)}
                  className="hidden"
                />
                <div className="mt-2 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => createCoverRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#47689E] bg-[#203D6D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#294E8A]"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    {newCoverDataUrl ? 'Change Cover' : 'Upload Cover Image'}
                  </button>
                  {newCoverDataUrl && (
                    <button
                      type="button"
                      onClick={() => setNewCoverDataUrl(null)}
                      className="text-xs text-red-300 hover:text-red-200"
                    >
                      Remove
                    </button>
                  )}
                </div>
                {newCoverDataUrl && (
                  <img
                    src={newCoverDataUrl}
                    alt="Cover preview"
                    className="mt-3 aspect-video w-48 rounded-lg border border-white/10 object-cover"
                  />
                )}
              </div>

              <div>
                <span className="block text-xs font-semibold text-[#C5D2E8]">
                  Add Existing Frames ({newSelectedFrameIds.length} selected)
                </span>
                <div className="mt-2 grid max-h-48 grid-cols-1 gap-2 overflow-y-auto rounded-lg border border-white/10 bg-[#0C0F14]/50 p-2.5 sm:grid-cols-2">
                  {availableFrames.length === 0 ? (
                    <p className="col-span-2 py-4 text-center text-xs text-[#9BB0D4]">
                      No frames available yet.
                    </p>
                  ) : (
                    availableFrames.map((f) => {
                      const checked = newSelectedFrameIds.includes(f.id);
                      return (
                        <label
                          key={f.id}
                          className={`flex cursor-pointer items-center gap-2.5 rounded-md border p-2 text-xs transition-colors ${
                            checked
                              ? 'border-[#91B3F5] bg-[#203D6D]'
                              : 'border-white/10 bg-[#172F57]/60 hover:border-white/25'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setNewSelectedFrameIds((prev) =>
                                checked ? prev.filter((id) => id !== f.id) : [...prev, f.id],
                              )
                            }
                            className="h-3.5 w-3.5 accent-[#91B3F5]"
                          />
                          <img
                            src={f.imageUrl}
                            alt=""
                            className="h-8 w-8 shrink-0 rounded bg-[#0C0F14] object-contain"
                          />
                          <span className="truncate font-medium text-white">{f.name}</span>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>

              <label className="flex cursor-pointer items-center justify-between rounded-lg border border-white/10 bg-[#203D6D]/50 px-4 py-2.5">
                <span className="text-sm font-medium text-white">Publish publicly</span>
                <input
                  type="checkbox"
                  checked={newPublished}
                  onChange={(e) => setNewPublished(e.target.checked)}
                  className="h-4 w-4 accent-[#91B3F5]"
                />
              </label>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-md border border-[#47689E] px-4 py-2 text-xs font-semibold text-[#C5D2E8] hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-md bg-white px-4 py-2 text-xs font-semibold text-[#0C0F14] hover:bg-[#EAF1FF] disabled:opacity-50"
                >
                  {creating ? 'Creating...' : 'Create Collection'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manage & Reorder Collection Modal */}
      {managingId && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-[#3B5C92] bg-[#172F57] p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-white">Manage Collection &amp; Frame Order</h2>
              <button
                type="button"
                onClick={() => setManagingId(null)}
                className="rounded p-1 text-[#C5D2E8] hover:bg-white/10 hover:text-white"
                aria-label="Close modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {manageLoading ? (
              <div className="mt-6 h-64 animate-pulse rounded-lg bg-[#203D6D]" />
            ) : (
              <form onSubmit={handleSaveManage} className="mt-5 space-y-6">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="edit-col-name" className="block text-xs font-semibold text-[#C5D2E8]">
                      Collection Name
                    </label>
                    <input
                      id="edit-col-name"
                      type="text"
                      required
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#3B5C92] bg-[#0C0F14]/70 px-3.5 py-2 text-sm text-white focus:border-[#91B3F5] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="edit-col-slug" className="block text-xs font-semibold text-[#C5D2E8]">
                      Slug
                    </label>
                    <input
                      id="edit-col-slug"
                      type="text"
                      required
                      value={editSlug}
                      onChange={(e) =>
                        setEditSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))
                      }
                      className="mt-1.5 w-full rounded-lg border border-[#3B5C92] bg-[#0C0F14]/70 px-3.5 py-2 font-mono-tabular text-sm text-white focus:border-[#91B3F5] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="edit-col-desc" className="block text-xs font-semibold text-[#C5D2E8]">
                    Description
                  </label>
                  <textarea
                    id="edit-col-desc"
                    rows={2}
                    value={editDesc}
                    onChange={(e) => setEditDesc(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-[#3B5C92] bg-[#0C0F14]/70 px-3.5 py-2 text-sm text-white focus:border-[#91B3F5] focus:outline-none"
                  />
                </div>

                {/* Cover Management */}
                <div>
                  <span className="block text-xs font-semibold text-[#C5D2E8]">Cover Image</span>
                  <input
                    ref={editCoverRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => handleCoverPick(e, setEditPendingCoverDataUrl)}
                    className="hidden"
                  />
                  <div className="mt-2 flex flex-wrap items-center gap-4">
                    {(editPendingCoverDataUrl || editCoverUrl) && (
                      <img
                        src={editPendingCoverDataUrl || editCoverUrl || ''}
                        alt="Collection cover"
                        className="aspect-video w-36 rounded-lg border border-white/10 object-cover"
                      />
                    )}
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => editCoverRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-md border border-[#47689E] bg-[#203D6D] px-3 py-2 text-xs font-semibold text-white hover:bg-[#294E8A]"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        Replace Cover
                      </button>
                      {(editPendingCoverDataUrl || editCoverUrl) && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditPendingCoverDataUrl(null);
                            setEditCoverUrl(null);
                          }}
                          className="text-xs text-red-300 hover:text-red-200"
                        >
                          Remove Cover
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Ordered Frames in Collection */}
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    Frames in This Collection ({orderedFrameIds.length})
                  </h3>
                  <p className="mt-0.5 text-xs text-[#C5D2E8]">
                    Drag rows or use the arrows to set display order on the public collection page.
                  </p>

                  {orderedFrameIds.length === 0 ? (
                    <div className="mt-3 rounded-lg border border-white/10 bg-[#0C0F14]/40 p-4 text-center text-xs text-[#9BB0D4]">
                      No frames assigned yet. Add existing frames from the list below.
                    </div>
                  ) : (
                    <div className="mt-3 space-y-2">
                      {orderedFrameIds.map((fid, index) => {
                        const f = frameLookup.get(fid);
                        if (!f) return null;
                        return (
                          <div
                            key={fid}
                            draggable
                            onDragStart={() => setDragIndex(index)}
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={() => handleDropReorder(index)}
                            className="flex items-center justify-between gap-3 rounded-lg border border-[#3B5C92] bg-[#203D6D] px-3 py-2"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <GripVertical className="h-4 w-4 shrink-0 cursor-grab text-[#91B3F5]" />
                              <span className="font-mono-tabular text-xs text-[#9BB0D4]">
                                {String(index + 1).padStart(2, '0')}
                              </span>
                              <img
                                src={f.imageUrl}
                                alt=""
                                className="h-9 w-9 shrink-0 rounded bg-[#0C0F14] object-contain"
                              />
                              <span className="truncate text-sm font-semibold text-white">
                                {f.name}
                              </span>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                disabled={index === 0}
                                onClick={() => moveFrame(index, -1)}
                                className="rounded p-1.5 text-[#C5D2E8] hover:bg-white/10 hover:text-white disabled:opacity-30"
                                aria-label="Move frame up"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={index === orderedFrameIds.length - 1}
                                onClick={() => moveFrame(index, 1)}
                                className="rounded p-1.5 text-[#C5D2E8] hover:bg-white/10 hover:text-white disabled:opacity-30"
                                aria-label="Move frame down"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setOrderedFrameIds((prev) => prev.filter((id) => id !== fid))
                                }
                                className="rounded px-2 py-1 text-xs text-red-300 hover:bg-red-950/50 hover:text-red-200"
                              >
                                Remove
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Add Existing Frames */}
                <div>
                  <h3 className="text-sm font-semibold text-white">Add Existing Frames</h3>
                  <div className="mt-2 grid max-h-44 grid-cols-1 gap-2 overflow-y-auto rounded-lg border border-white/10 bg-[#0C0F14]/50 p-2.5 sm:grid-cols-2">
                    {availableFrames
                      .filter((f) => !orderedFrameIds.includes(f.id))
                      .map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setOrderedFrameIds((prev) => [...prev, f.id])}
                          className="flex items-center gap-2.5 rounded-md border border-white/10 bg-[#172F57]/80 p-2 text-left text-xs transition-colors hover:border-[#91B3F5]"
                        >
                          <Plus className="h-3.5 w-3.5 shrink-0 text-[#91B3F5]" />
                          <img
                            src={f.imageUrl}
                            alt=""
                            className="h-8 w-8 shrink-0 rounded bg-[#0C0F14] object-contain"
                          />
                          <span className="truncate font-medium text-white">{f.name}</span>
                        </button>
                      ))}
                    {availableFrames.every((f) => orderedFrameIds.includes(f.id)) && (
                      <p className="col-span-2 py-3 text-center text-xs text-[#9BB0D4]">
                        All available frames are already in this collection.
                      </p>
                    )}
                  </div>
                </div>

                <label className="flex cursor-pointer items-center justify-between rounded-lg border border-white/10 bg-[#203D6D]/50 px-4 py-2.5">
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
                    onClick={() => setManagingId(null)}
                    className="rounded-md border border-[#47689E] px-4 py-2 text-xs font-semibold text-[#C5D2E8] hover:text-white"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingManage}
                    className="rounded-md bg-white px-4 py-2 text-xs font-semibold text-[#0C0F14] hover:bg-[#EAF1FF] disabled:opacity-50"
                  >
                    {savingManage ? 'Saving...' : 'Save Collection'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </ProtectedGate>
  );
}
