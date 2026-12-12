import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { fetchHomeData } from '../lib/api.ts';
import type { HomeData } from '../types.ts';
import { ImageWithFallback } from '../components/ImageWithFallback.tsx';

export function HomePage() {
  const [data, setData] = useState<HomeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'NodeFrame — Avatar Frames & Collections';
    let cancelled = false;
    fetchHomeData()
      .then((res) => {
        if (!cancelled) {
          setData(res);
          setError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load frames right now.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const spotlight = data?.featuredCollections[0] ?? null;

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
      {/* Hero Section matching The Noders layout */}
      <section className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <p className="text-sm font-medium text-[#C5D2E8]">
            NodeFrame Avatar Platform
          </p>
          <h1
            className="mt-4 font-bold tracking-tight text-white [text-wrap:balance]"
            style={{ fontSize: 'clamp(2.25rem, 4.2vw, 3.65rem)', lineHeight: 1.08 }}
          >
            Where communities create, share, and wear custom avatar frames.
          </h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-[#C5D2E8]">
            Upload a transparent PNG frame, organize event campaigns into collections, and share one
            public link. Visitors upload their own photo, frame it locally in their browser, and
            download in seconds.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3.5">
            <Link
              to="/create"
              className="inline-flex items-center gap-2 rounded-md bg-white px-5 py-3 text-sm font-semibold text-[#0C0F14] transition-colors hover:bg-[#EAF1FF] whitespace-nowrap shrink-0"
            >
              Create a Frame
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/collections"
              className="inline-flex items-center gap-2 rounded-md border border-[#47689E] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#172F57] whitespace-nowrap shrink-0"
            >
              Explore Collections
            </Link>
          </div>
        </div>

        <div className="lg:col-span-5">
          {loading ? (
            <div className="h-52 animate-pulse rounded-xl border border-[#314E7E] bg-[#172F57]" />
          ) : spotlight ? (
            <div className="rounded-xl border border-[#314E7E] bg-[#172F57] p-6">
              <p className="text-xs font-medium text-[#91B3F5]">
                Featured collection · {spotlight.frameCount}{' '}
                {spotlight.frameCount === 1 ? 'frame' : 'frames'}
              </p>
              <h2 className="mt-2.5 text-xl font-bold tracking-tight text-white">
                {spotlight.name}
              </h2>
              <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-[#C5D2E8]">
                {spotlight.description}
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-5 text-sm font-semibold">
                <Link
                  to={`/collections/${spotlight.slug}`}
                  className="inline-flex items-center gap-1.5 text-white hover:text-[#91B3F5]"
                >
                  Open collection
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/frames"
                  className="text-[#C5D2E8] hover:text-white"
                >
                  Browse individual frames
                </Link>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-[#314E7E] bg-[#172F57] p-6">
              <p className="text-xs font-medium text-[#91B3F5]">Ready for your event</p>
              <h2 className="mt-2 text-xl font-bold text-white">Launch your first frame</h2>
              <p className="mt-2 text-sm text-[#C5D2E8]">
                Publish a transparent PNG frame and share it with participants without requiring sign-up.
              </p>
              <Link
                to="/create"
                className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-white hover:text-[#91B3F5]"
              >
                Create a Frame
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          )}
        </div>
      </section>

      {/* 4-Card Stats Strip */}
      <section className="mt-10 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-[#314E7E] bg-[#172F57] px-5 py-4">
          <p className="text-2xl font-bold text-white tabular-nums">
            {data ? data.stats.collectionsCount.toLocaleString() : '—'}
          </p>
          <p className="mt-1 text-xs text-[#C5D2E8]">collections published</p>
        </div>
        <div className="rounded-xl border border-[#314E7E] bg-[#172F57] px-5 py-4">
          <p className="text-2xl font-bold text-[#91B3F5] tabular-nums">
            {data ? data.stats.framesCount.toLocaleString() : '—'}
          </p>
          <p className="mt-1 text-xs text-[#C5D2E8]">avatar frames available</p>
        </div>
        <div className="rounded-xl border border-[#314E7E] bg-[#172F57] px-5 py-4">
          <p className="text-2xl font-bold text-white tabular-nums">
            {data ? data.stats.viewsCount.toLocaleString() : '—'}
          </p>
          <p className="mt-1 text-xs text-[#C5D2E8]">frame page views</p>
        </div>
        <div className="rounded-xl border border-[#314E7E] bg-[#172F57] px-5 py-4">
          <p className="text-2xl font-bold text-emerald-300 tabular-nums">
            {data ? data.stats.downloadsCount.toLocaleString() : '—'}
          </p>
          <p className="mt-1 text-xs text-[#C5D2E8]">avatars downloaded</p>
        </div>
      </section>

      {error && (
        <div className="mt-8 rounded-xl border border-red-400/40 bg-[#172F57] px-5 py-4 text-sm text-red-200">
          {error}
        </div>
      )}

      {/* Featured Collections */}
      <section className="mt-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-white">Featured Collections</h2>
            <p className="mt-1 text-sm text-[#C5D2E8]">
              Themed frame packs organized for competitions, clubs, and community campaigns.
            </p>
          </div>
          <Link
            to="/collections"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#91B3F5] hover:text-white whitespace-nowrap shrink-0"
          >
            Browse All Collections
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {loading ? (
          <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-3">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="h-72 animate-pulse rounded-xl border border-[#314E7E] bg-[#172F57]"
              />
            ))}
          </div>
        ) : data && data.featuredCollections.length > 0 ? (
          <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-3">
            {data.featuredCollections.slice(0, 6).map((col) => (
              <Link
                key={col.id}
                to={`/collections/${col.slug}`}
                className="group flex flex-col overflow-hidden rounded-xl border border-[#314E7E] bg-[#172F57] transition-colors hover:border-[#91B3F5]"
              >
                <div className="aspect-video w-full overflow-hidden border-b border-white/10">
                  <ImageWithFallback
                    src={col.coverImageUrl}
                    alt={`${col.name} collection cover`}
                    fallbackLabel={col.name}
                    className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                  />
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-center gap-2 text-xs text-[#91B3F5] tabular-nums">
                    <span>
                      {col.frameCount} {col.frameCount === 1 ? 'frame' : 'frames'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate text-[#C5D2E8]">by {col.creatorName}</span>
                  </div>
                  <h3 className="mt-2 text-lg font-bold text-white group-hover:text-[#91B3F5]">
                    {col.name}
                  </h3>
                  <p className="mt-1.5 line-clamp-2 flex-1 text-sm text-[#C5D2E8]">
                    {col.description || 'Explore and try frames in this collection.'}
                  </p>
                  <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-white">
                    View collection
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <div className="mt-6 rounded-xl border border-[#314E7E] bg-[#172F57] p-8 text-center text-sm text-[#C5D2E8]">
            No public collections yet. Create one from your dashboard.
          </div>
        )}
      </section>

      {/* Recent Frames */}
      <section className="mt-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-white">Recent Frames</h2>
            <p className="mt-1 text-sm text-[#C5D2E8]">
              Select any frame to upload your photo and download your avatar immediately.
            </p>
          </div>
          <Link
            to="/frames"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#91B3F5] hover:text-white whitespace-nowrap shrink-0"
          >
            View All Frames
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {loading ? (
          <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-64 animate-pulse rounded-xl border border-[#314E7E] bg-[#172F57]"
              />
            ))}
          </div>
        ) : data && data.recentFrames.length > 0 ? (
          <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {data.recentFrames.map((frame) => (
              <Link
                key={frame.id}
                to={`/frame/${frame.slug}`}
                className="group flex flex-col overflow-hidden rounded-xl border border-[#314E7E] bg-[#172F57] p-4 transition-colors hover:border-[#91B3F5]"
              >
                <div className="aspect-square w-full overflow-hidden rounded-lg border border-white/10 alpha-checkerboard p-2">
                  <ImageWithFallback
                    src={frame.imageUrl}
                    alt={`${frame.name} frame preview`}
                    className="h-full w-full object-contain transition-transform duration-200 group-hover:scale-[1.03]"
                  />
                </div>
                <div className="mt-3.5 flex-1">
                  <h3 className="truncate text-base font-bold text-white group-hover:text-[#91B3F5]">
                    {frame.name}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#C5D2E8]">
                    {frame.description || 'Transparent PNG avatar frame.'}
                  </p>
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-3 text-xs text-[#9BB0D4]">
                  <span className="truncate">by {frame.creatorName}</span>
                  <span className="font-mono-tabular shrink-0">
                    {frame.width}×{frame.height}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <div className="mt-6 rounded-xl border border-[#314E7E] bg-[#172F57] p-8 text-center text-sm text-[#C5D2E8]">
            No published frames yet.
          </div>
        )}
      </section>

      {/* How It Works */}
      <section className="mt-16 border-t border-white/10 pt-12">
        <h2 className="text-2xl font-bold tracking-tight text-white">How It Works</h2>
        <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-3">
          <div className="rounded-xl border border-[#314E7E] bg-[#172F57] p-6">
            <h3 className="text-base font-bold text-white">01. Create a frame</h3>
            <p className="mt-2 text-sm leading-relaxed text-[#C5D2E8]">
              Upload a transparent PNG overlay, add a title and description, and optionally group
              related frames into a themed collection.
            </p>
          </div>
          <div className="rounded-xl border border-[#314E7E] bg-[#172F57] p-6">
            <h3 className="text-base font-bold text-white">02. Share its link</h3>
            <p className="mt-2 text-sm leading-relaxed text-[#C5D2E8]">
              Copy the public frame or collection URL and share it with participants, students, or
              community members. No login required to browse.
            </p>
          </div>
          <div className="rounded-xl border border-[#314E7E] bg-[#172F57] p-6">
            <h3 className="text-base font-bold text-white">03. Upload and download</h3>
            <p className="mt-2 text-sm leading-relaxed text-[#C5D2E8]">
              Visitors select a photo, drag and zoom directly inside the browser canvas, and export a
              crisp PNG avatar at original resolution.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
