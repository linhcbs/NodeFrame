import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, Copy } from 'lucide-react';
import { fetchPublicCollectionBySlug } from '../lib/api.ts';
import type { PublicCollectionDetail } from '../types.ts';
import { ImageWithFallback } from '../components/ImageWithFallback.tsx';
import { useToast } from '../context/ToastContext.tsx';

export function CollectionDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const { showToast } = useToast();
  const [collection, setCollection] = useState<PublicCollectionDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    setLoading(true);
    setNotFound(false);

    fetchPublicCollectionBySlug(slug)
      .then((data) => {
        if (!cancelled) {
          setCollection(data);
          document.title = `${data.name} — NodeFrame`;
        }
      })
      .catch(() => {
        if (!cancelled) {
          setNotFound(true);
          document.title = 'Collection Not Found — NodeFrame';
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [slug]);

  const handleCopyUrl = async () => {
    const shareUrl = `${window.location.origin}/collections/${slug}`;
    await navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    showToast('Collection link copied to clipboard.');
    window.setTimeout(() => setCopied(false), 2000);
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="h-64 animate-pulse rounded-xl border border-[#314E7E] bg-[#172F57]" />
      </div>
    );
  }

  if (notFound || !collection) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <div className="rounded-xl border border-[#314E7E] bg-[#172F57] p-8">
          <h1 className="text-2xl font-bold text-white">Collection not found</h1>
          <p className="mt-2 text-sm text-[#C5D2E8]">
            This collection may have been unpublished or removed by its creator.
          </p>
          <Link
            to="/collections"
            className="mt-6 inline-flex items-center gap-2 rounded-md bg-white px-4 py-2.5 text-sm font-semibold text-[#0C0F14] hover:bg-[#EAF1FF]"
          >
            Browse Collections
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <Link
        to="/collections"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#C5D2E8] hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" />
        All Collections
      </Link>

      {/* Collection Header */}
      <div className="mt-5 overflow-hidden rounded-xl border border-[#314E7E] bg-[#172F57]">
        <div className="grid grid-cols-1 lg:grid-cols-12">
          <div className="aspect-video w-full lg:col-span-5 lg:aspect-auto lg:h-full">
            <ImageWithFallback
              src={collection.coverImageUrl}
              alt={`${collection.name} cover`}
              fallbackLabel={collection.name}
              className="h-full w-full object-cover"
            />
          </div>
          <div className="flex flex-col justify-center p-6 sm:p-8 lg:col-span-7">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#91B3F5] tabular-nums">
              <span>
                {collection.frames.length}{' '}
                {collection.frames.length === 1 ? 'frame' : 'frames'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-[#C5D2E8]">Created by {collection.creatorName}</span>
            </div>
            <h1 className="mt-2.5 text-3xl font-bold tracking-tight text-white">
              {collection.name}
            </h1>
            {collection.description && (
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#C5D2E8]">
                {collection.description}
              </p>
            )}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleCopyUrl}
                className="inline-flex items-center gap-2 rounded-md border border-[#47689E] bg-[#203D6D] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#294E8A]"
              >
                {copied ? <Check className="h-4 w-4 text-emerald-300" /> : <Copy className="h-4 w-4" />}
                {copied ? 'Link Copied' : 'Share Collection Link'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Selectable Frames Gallery */}
      <section className="mt-10">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-white">Choose a Frame</h2>
            <p className="mt-1 text-sm text-[#C5D2E8]">
              Select any frame below to upload your photo and download your avatar.
            </p>
          </div>
        </div>

        {collection.frames.length === 0 ? (
          <div className="mt-6 rounded-xl border border-[#314E7E] bg-[#172F57] p-10 text-center text-sm text-[#C5D2E8]">
            No published frames are currently inside this collection.
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {collection.frames.map((frame) => (
              <Link
                key={frame.id}
                to={`/frame/${frame.slug}?from=${encodeURIComponent(collection.slug)}`}
                className="group flex flex-col overflow-hidden rounded-xl border border-[#314E7E] bg-[#172F57] p-5 transition-colors hover:border-[#91B3F5]"
              >
                <div className="aspect-square w-full overflow-hidden rounded-lg border border-white/10 alpha-checkerboard p-3">
                  <ImageWithFallback
                    src={frame.imageUrl}
                    alt={`${frame.name} frame`}
                    className="h-full w-full object-contain transition-transform duration-200 group-hover:scale-[1.03]"
                  />
                </div>
                <div className="mt-4 flex-1">
                  <h3 className="text-lg font-bold text-white group-hover:text-[#91B3F5]">
                    {frame.name}
                  </h3>
                  {frame.description && (
                    <p className="mt-1.5 line-clamp-2 text-sm text-[#C5D2E8]">
                      {frame.description}
                    </p>
                  )}
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3.5 text-sm font-semibold text-white">
                  <span className="inline-flex items-center gap-1.5 group-hover:text-[#91B3F5]">
                    Use this frame
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </span>
                  <span className="font-mono-tabular text-xs font-normal text-[#9BB0D4]">
                    {frame.width}×{frame.height}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
