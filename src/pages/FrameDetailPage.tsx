import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Check, Copy } from 'lucide-react';
import { fetchPublicFrameBySlug, recordFrameView } from '../lib/api.ts';
import { claimFrameViewSlot, getAnalyticsSessionId } from '../lib/analytics.ts';
import type { PublicFrameDetail } from '../types.ts';
import { AvatarEditor } from '../components/AvatarEditor.tsx';
import { useToast } from '../context/ToastContext.tsx';

export function FrameDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams] = useSearchParams();
  const fromCollectionSlug = searchParams.get('from');
  const { showToast } = useToast();

  const [frame, setFrame] = useState<PublicFrameDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    setLoading(true);
    setNotFound(false);

    fetchPublicFrameBySlug(slug)
      .then((data) => {
        if (cancelled) return;
        setFrame(data);
        document.title = `${data.name} — NodeFrame`;

        // Deduplicated public view tracking (only once per session cooldown window)
        if (claimFrameViewSlot(slug)) {
          const sessionId = getAnalyticsSessionId();
          recordFrameView(slug, sessionId).then((res) => {
            if (!cancelled && res) {
              setFrame((prev) =>
                prev
                  ? {
                      ...prev,
                      viewCount: res.viewCount,
                      downloadCount: res.downloadCount,
                    }
                  : prev,
              );
            }
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setNotFound(true);
          document.title = 'Frame Not Found — NodeFrame';
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [slug]);

  const handleCopyShareUrl = async () => {
    const url = `${window.location.origin}/frame/${slug}`;
    await navigator.clipboard.writeText(url);
    setCopied(true);
    showToast('Frame link copied to clipboard.');
    window.setTimeout(() => setCopied(false), 2000);
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="h-[520px] animate-pulse rounded-xl border border-[#314E7E] bg-[#172F57]" />
      </div>
    );
  }

  if (notFound || !frame) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <div className="rounded-xl border border-[#314E7E] bg-[#172F57] p-8">
          <h1 className="text-2xl font-bold text-white">Frame not found</h1>
          <p className="mt-2 text-sm text-[#C5D2E8]">
            This frame link may have expired, been unpublished, or been removed by its creator.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link
              to="/collections"
              className="rounded-md bg-white px-4 py-2.5 text-sm font-semibold text-[#0C0F14] hover:bg-[#EAF1FF]"
            >
              Explore Collections
            </Link>
            <Link
              to="/frames"
              className="rounded-md border border-[#47689E] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#203D6D]"
            >
              Browse Frames
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const activeParentCollection =
    frame.collections.find((c) => c.slug === fromCollectionSlug) ?? frame.collections[0] ?? null;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      {/* Top Breadcrumb & Share Action */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 text-sm">
          {activeParentCollection ? (
            <Link
              to={`/collections/${activeParentCollection.slug}`}
              className="inline-flex items-center gap-1.5 font-medium text-[#91B3F5] hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to {activeParentCollection.name}
            </Link>
          ) : (
            <Link
              to="/frames"
              className="inline-flex items-center gap-1.5 font-medium text-[#C5D2E8] hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" />
              All Frames
            </Link>
          )}
        </div>

        <button
          type="button"
          onClick={handleCopyShareUrl}
          className="inline-flex items-center gap-2 rounded-md border border-[#47689E] bg-[#172F57] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#234378]"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? 'Link Copied' : 'Copy Share Link'}
        </button>
      </div>

      {/* Frame Title & Metadata */}
      <div className="mt-5 mb-8">
        <div className="flex flex-wrap items-center gap-2 text-xs text-[#91B3F5]">
          <span>by {frame.creatorName}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-tabular text-[#C5D2E8]">
            {frame.width}×{frame.height} px
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums text-[#C5D2E8]">
            {frame.viewCount.toLocaleString()} {frame.viewCount === 1 ? 'view' : 'views'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums text-[#C5D2E8]">
            {frame.downloadCount.toLocaleString()}{' '}
            {frame.downloadCount === 1 ? 'download' : 'downloads'}
          </span>
        </div>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-white">{frame.name}</h1>
        {frame.description && (
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#C5D2E8]">
            {frame.description}
          </p>
        )}

        {frame.collections.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-[#C5D2E8]">
            <span>In collections:</span>
            {frame.collections.map((col, idx) => (
              <span key={col.id} className="inline-flex items-center gap-2">
                {idx > 0 && <span aria-hidden="true">·</span>}
                <Link
                  to={`/collections/${col.slug}`}
                  className="font-medium text-[#91B3F5] hover:text-white hover:underline"
                >
                  {col.name}
                </Link>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Core Interactive Canvas Editor */}
      <AvatarEditor
        frameName={frame.name}
        frameSlug={frame.slug}
        frameImageUrl={frame.imageUrl}
        frameWidth={frame.width}
        frameHeight={frame.height}
        onStatsUpdate={(counts) =>
          setFrame((prev) =>
            prev
              ? {
                  ...prev,
                  viewCount: counts.viewCount,
                  downloadCount: counts.downloadCount,
                }
              : prev,
          )
        }
      />
    </div>
  );
}
