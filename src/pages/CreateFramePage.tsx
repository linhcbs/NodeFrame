import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, Copy, Eye, ImagePlus, Upload } from 'lucide-react';
import { ProtectedGate } from '../components/ProtectedGate.tsx';
import { createCreatorFrame, uploadFrameImage } from '../lib/api.ts';
import { slugify } from '../lib/slug.ts';
import { useToast } from '../context/ToastContext.tsx';
import type { CreatorFrame } from '../types.ts';

const SAMPLE_PORTRAIT_URL = '/src/assets/images/sample_portrait_student_1797055270464.jpg';
const MAX_FRAME_SIZE = 5 * 1024 * 1024;

function checkPngTransparency(img: HTMLImageElement): boolean {
  try {
    const canvas = document.createElement('canvas');
    const sampleSize = 128;
    canvas.width = sampleSize;
    canvas.height = sampleSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) return true;
    ctx.drawImage(img, 0, 0, sampleSize, sampleSize);
    const data = ctx.getImageData(0, 0, sampleSize, sampleSize).data;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] < 250) return true;
    }
    return false;
  } catch {
    return true;
  }
}

export function CreateFramePage() {
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [description, setDescription] = useState('');
  const [isPublished, setIsPublished] = useState(true);

  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [dimensions, setDimensions] = useState<{ width: number; height: number } | null>(null);
  const [fileSizeBytes, setFileSizeBytes] = useState<number>(0);
  const [hasAlpha, setHasAlpha] = useState<boolean>(true);
  const [previewMode, setPreviewMode] = useState<'sample' | 'frame'>('sample');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdFrame, setCreatedFrame] = useState<CreatorFrame | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    document.title = 'Create Frame — NodeFrame';
  }, []);

  const handleNameChange = (val: string) => {
    setName(val);
    if (!slugTouched) {
      setSlug(val ? slugify(val) : '');
    }
  };

  const handleFileSelect = (e: ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.type !== 'image/png') {
      setError('Please upload a PNG file (.png) so transparency is preserved.');
      e.target.value = '';
      return;
    }
    if (file.size > MAX_FRAME_SIZE) {
      setError('Frame image must be 5 MB or smaller.');
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result;
      if (typeof dataUrl !== 'string') return;
      const img = new Image();
      img.onload = () => {
        if (img.naturalWidth < 128 || img.naturalHeight < 128) {
          setError('Frame dimensions must be at least 128 × 128 px.');
          return;
        }
        if (img.naturalWidth > 4096 || img.naturalHeight > 4096) {
          setError('Frame dimensions must not exceed 4096 × 4096 px.');
          return;
        }
        const transparent = checkPngTransparency(img);
        setHasAlpha(transparent);
        setPreviewDataUrl(dataUrl);
        setDimensions({ width: img.naturalWidth, height: img.naturalHeight });
        setFileSizeBytes(file.size);
      };
      img.onerror = () => {
        setError('Could not read PNG file. Please try another file.');
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!previewDataUrl || !dimensions) {
      setError('Please upload a transparent PNG frame image first.');
      return;
    }
    if (name.trim().length < 2) {
      setError('Please enter a frame name (at least 2 characters).');
      return;
    }

    setSubmitting(true);
    try {
      const uploaded = await uploadFrameImage(previewDataUrl);
      const created = await createCreatorFrame({
        name: name.trim(),
        description: description.trim(),
        slug: slug.trim() || undefined,
        imageUrl: uploaded.imageUrl,
        width: uploaded.width,
        height: uploaded.height,
        isPublished,
      });
      setCreatedFrame(created);
      showToast(isPublished ? 'Frame published successfully.' : 'Frame saved as draft.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to publish frame.';
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetForm = () => {
    setCreatedFrame(null);
    setName('');
    setSlug('');
    setSlugTouched(false);
    setDescription('');
    setPreviewDataUrl(null);
    setDimensions(null);
    setFileSizeBytes(0);
    setHasAlpha(true);
    setError(null);
  };

  const handleCopyPublishedUrl = async () => {
    if (!createdFrame) return;
    const url = `${window.location.origin}/frame/${createdFrame.slug}`;
    await navigator.clipboard.writeText(url);
    setCopied(true);
    showToast('Public frame link copied.');
    window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <ProtectedGate
      title="Sign in to create avatar frames"
      description="Creator accounts let you upload transparent PNG frames, customize public URLs, and organize frames into collections."
    >
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        {createdFrame ? (
          <div className="mx-auto max-w-2xl rounded-xl border border-[#314E7E] bg-[#172F57] p-8">
            <p className="text-xs font-semibold text-[#91B3F5]">
              {createdFrame.isPublished ? 'Published and ready to share' : 'Saved as draft'}
            </p>
            <h1 className="mt-2 text-2xl font-bold text-white">{createdFrame.name}</h1>
            <p className="mt-2 text-sm text-[#C5D2E8]">
              {createdFrame.isPublished
                ? 'Share this public URL with participants. No sign-in is required for visitors to upload photos and download avatars.'
                : 'This frame is currently saved as a private draft. Publish it anytime from My Frames.'}
            </p>

            <div className="mt-6 flex flex-col gap-3 rounded-lg border border-[#3B5C92] bg-[#0C0F14] p-4 sm:flex-row sm:items-center sm:justify-between">
              <code className="truncate font-mono-tabular text-xs text-[#91B3F5]">
                {`${window.location.origin}/frame/${createdFrame.slug}`}
              </code>
              <button
                type="button"
                onClick={handleCopyPublishedUrl}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md bg-white px-3.5 py-2 text-xs font-semibold text-[#0C0F14] hover:bg-[#EAF1FF]"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy URL'}
              </button>
            </div>

            <div className="mt-6 flex flex-wrap gap-3">
              {createdFrame.isPublished && (
                <Link
                  to={`/frame/${createdFrame.slug}`}
                  className="inline-flex items-center gap-2 rounded-md bg-white px-4 py-2.5 text-sm font-semibold text-[#0C0F14] hover:bg-[#EAF1FF]"
                >
                  Open Frame Page
                  <ArrowRight className="h-4 w-4" />
                </Link>
              )}
              <Link
                to="/dashboard/frames"
                className="inline-flex items-center gap-2 rounded-md border border-[#47689E] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#203D6D]"
              >
                Manage My Frames
              </Link>
              <button
                type="button"
                onClick={handleResetForm}
                className="inline-flex items-center gap-2 rounded-md border border-white/15 px-4 py-2.5 text-sm font-medium text-[#C5D2E8] hover:text-white"
              >
                Create Another Frame
              </button>
            </div>
          </div>
        ) : (
          <div>
            <div className="mb-8">
              <h1 className="text-3xl font-bold tracking-tight text-white">Create an Avatar Frame</h1>
              <p className="mt-1.5 text-sm text-[#C5D2E8]">
                Upload a transparent PNG overlay, preview how it wraps around a portrait, and publish your shareable link.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-8 lg:grid-cols-12">
              {/* Left Form Fields */}
              <div className="space-y-6 rounded-xl border border-[#314E7E] bg-[#172F57] p-6 lg:col-span-6">
                <div>
                  <label className="block text-sm font-semibold text-white">
                    Transparent PNG Frame
                  </label>
                  <p className="mt-1 text-xs text-[#C5D2E8]">
                    Recommended square PNG (e.g. 800×800 or 1080×1080), up to 5 MB, with a transparent center cutout.
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png"
                    onChange={handleFileSelect}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-3 flex w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-[#4E74B3] bg-[#203D6D]/60 px-4 py-7 text-center transition-colors hover:border-[#91B3F5] hover:bg-[#203D6D]"
                  >
                    {previewDataUrl ? (
                      <>
                        <Upload className="h-5 w-5 text-[#91B3F5]" />
                        <span className="text-sm font-semibold text-white">Replace PNG Frame</span>
                        {dimensions && (
                          <span className="font-mono-tabular text-xs text-[#C5D2E8]">
                            {dimensions.width}×{dimensions.height} px ·{' '}
                            {Math.round(fileSizeBytes / 1024)} KB
                          </span>
                        )}
                      </>
                    ) : (
                      <>
                        <ImagePlus className="h-6 w-6 text-[#91B3F5]" />
                        <span className="text-sm font-semibold text-white">
                          Select Transparent PNG File
                        </span>
                        <span className="text-xs text-[#9BB0D4]">PNG only · Max 5 MB</span>
                      </>
                    )}
                  </button>

                  {previewDataUrl && !hasAlpha && (
                    <p className="mt-2.5 rounded-md border border-amber-400/40 bg-amber-950/40 px-3 py-2 text-xs text-amber-200">
                      This PNG appears fully opaque. Make sure the center area is transparent so participants&apos; photos remain visible underneath.
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="frame-name" className="block text-sm font-semibold text-white">
                    Frame Name
                  </label>
                  <input
                    id="frame-name"
                    type="text"
                    required
                    maxLength={100}
                    value={name}
                    onChange={(e) => handleNameChange(e.target.value)}
                    placeholder="e.g. PAIC 2026 Official Frame"
                    className="mt-2 w-full rounded-lg border border-[#3B5C92] bg-[#0C0F14]/70 px-3.5 py-2.5 text-sm text-white placeholder-[#7D95BC] focus:border-[#91B3F5] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="frame-slug" className="block text-sm font-semibold text-white">
                    Public URL Slug
                  </label>
                  <div className="mt-2 flex items-center overflow-hidden rounded-lg border border-[#3B5C92] bg-[#0C0F14]/70 focus-within:border-[#91B3F5]">
                    <span className="border-r border-white/10 bg-[#0C0F14] px-3 py-2.5 font-mono-tabular text-xs text-[#9BB0D4]">
                      /frame/
                    </span>
                    <input
                      id="frame-slug"
                      type="text"
                      value={slug}
                      onChange={(e) => {
                        setSlugTouched(true);
                        setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''));
                      }}
                      placeholder="paic-2026-official"
                      className="w-full bg-transparent px-3 py-2.5 font-mono-tabular text-sm text-white placeholder-[#7D95BC] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="frame-desc" className="block text-sm font-semibold text-white">
                    Description <span className="font-normal text-[#9BB0D4]">(optional)</span>
                  </label>
                  <textarea
                    id="frame-desc"
                    rows={3}
                    maxLength={400}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Short instructions or event details shown to participants..."
                    className="mt-2 w-full rounded-lg border border-[#3B5C92] bg-[#0C0F14]/70 px-3.5 py-2.5 text-sm text-white placeholder-[#7D95BC] focus:border-[#91B3F5] focus:outline-none"
                  />
                </div>

                <label className="flex cursor-pointer items-center justify-between rounded-lg border border-white/10 bg-[#203D6D]/50 px-4 py-3">
                  <div>
                    <span className="block text-sm font-semibold text-white">Publish immediately</span>
                    <span className="block text-xs text-[#C5D2E8]">
                      Anyone with the link can use this frame right away.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={isPublished}
                    onChange={(e) => setIsPublished(e.target.checked)}
                    className="h-4 w-4 accent-[#91B3F5]"
                  />
                </label>

                {error && (
                  <div className="rounded-lg border border-red-400/40 bg-red-950/40 px-4 py-3 text-sm text-red-200">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-lg bg-white px-5 py-3 text-sm font-semibold text-[#0C0F14] transition-colors hover:bg-[#EAF1FF] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submitting
                    ? 'Uploading & Publishing...'
                    : isPublished
                      ? 'Publish Frame'
                      : 'Save Draft'}
                </button>
              </div>

              {/* Right Live Preview Panel */}
              <div className="rounded-xl border border-[#314E7E] bg-[#172F57] p-6 lg:col-span-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Eye className="h-4 w-4 text-[#91B3F5]" />
                    <h2 className="text-base font-semibold text-white">Live Preview</h2>
                  </div>

                  <div className="flex items-center gap-1 rounded-lg bg-[#0C0F14] p-1">
                    <button
                      type="button"
                      onClick={() => setPreviewMode('sample')}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                        previewMode === 'sample'
                          ? 'bg-[#203D6D] text-white'
                          : 'text-[#C5D2E8] hover:text-white'
                      }`}
                    >
                      With Sample Photo
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewMode('frame')}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                        previewMode === 'frame'
                          ? 'bg-[#203D6D] text-white'
                          : 'text-[#C5D2E8] hover:text-white'
                      }`}
                    >
                      Frame Only
                    </button>
                  </div>
                </div>

                <div className="relative mx-auto mt-6 aspect-square w-full max-w-[420px] overflow-hidden rounded-lg border border-[#3B5C92] alpha-checkerboard">
                  {previewMode === 'sample' && (
                    <img
                      src={SAMPLE_PORTRAIT_URL}
                      alt="Sample portrait behind uploaded frame"
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 h-full w-full object-cover"
                    />
                  )}
                  {previewDataUrl ? (
                    <img
                      src={previewDataUrl}
                      alt="Uploaded transparent PNG frame overlay"
                      className="relative z-10 h-full w-full object-contain"
                    />
                  ) : (
                    <div className="relative z-10 flex h-full w-full items-center justify-center bg-[#0C0F14]/45 p-6 text-center">
                      <p className="max-w-xs text-sm text-[#C5D2E8]">
                        Upload a transparent PNG on the left to inspect how it frames a portrait.
                      </p>
                    </div>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between text-xs text-[#C5D2E8]">
                  <span>{name.trim() || 'Untitled Frame'}</span>
                  <span className="font-mono-tabular">
                    {dimensions ? `${dimensions.width}×${dimensions.height} px` : 'PNG overlay'}
                  </span>
                </div>
              </div>
            </form>
          </div>
        )}
      </div>
    </ProtectedGate>
  );
}
