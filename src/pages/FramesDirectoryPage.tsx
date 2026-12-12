import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Search } from 'lucide-react';
import { fetchPublicFrames } from '../lib/api.ts';
import type { PublicFrame } from '../types.ts';
import { ImageWithFallback } from '../components/ImageWithFallback.tsx';

export function FramesDirectoryPage() {
  const [frames, setFrames] = useState<PublicFrame[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'Frames — NodeFrame';
  }, []);

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setLoading(true);
      fetchPublicFrames(query)
        .then((items) => {
          if (!cancelled) {
            setFrames(items);
            setError(null);
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setError(err instanceof Error ? err.message : 'Failed to load frames.');
          }
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-white">Avatar Frames</h1>
          <p className="mt-1.5 text-sm text-[#C5D2E8]">
            Choose any published frame to upload your photo and generate your avatar.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#91B3F5]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search frames..."
            className="w-full rounded-lg border border-[#3B5C92] bg-[#172F57] py-2.5 pl-10 pr-4 text-sm text-white placeholder-[#9BB0D4] focus:border-[#91B3F5] focus:outline-none"
          />
        </div>
      </div>

      {error && (
        <div className="mt-6 rounded-xl border border-red-400/40 bg-[#172F57] p-4 text-sm text-red-200">
          {error}
        </div>
      )}

      {loading ? (
        <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-64 animate-pulse rounded-xl border border-[#314E7E] bg-[#172F57]"
            />
          ))}
        </div>
      ) : frames.length === 0 ? (
        <div className="mt-8 rounded-xl border border-[#314E7E] bg-[#172F57] p-12 text-center">
          <p className="text-base font-semibold text-white">No frames matched your search</p>
          <p className="mt-1 text-sm text-[#C5D2E8]">
            Try another search term or publish a new transparent PNG frame.
          </p>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {frames.map((frame) => (
            <Link
              key={frame.id}
              to={`/frame/${frame.slug}`}
              className="group flex flex-col overflow-hidden rounded-xl border border-[#314E7E] bg-[#172F57] p-4 transition-colors hover:border-[#91B3F5]"
            >
              <div className="aspect-square w-full overflow-hidden rounded-lg border border-white/10 alpha-checkerboard p-2">
                <ImageWithFallback
                  src={frame.imageUrl}
                  alt={frame.name}
                  className="h-full w-full object-contain transition-transform duration-200 group-hover:scale-[1.03]"
                />
              </div>
              <div className="mt-3.5 flex-1">
                <h2 className="truncate text-base font-bold text-white group-hover:text-[#91B3F5]">
                  {frame.name}
                </h2>
                <p className="mt-1 line-clamp-2 text-xs text-[#C5D2E8]">
                  {frame.description || 'Transparent PNG avatar frame.'}
                </p>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-3 text-xs text-[#9BB0D4]">
                <span className="inline-flex items-center gap-1 font-semibold text-white group-hover:text-[#91B3F5]">
                  Use frame <ArrowRight className="h-3 w-3" />
                </span>
                <span className="font-mono-tabular">
                  {frame.width}×{frame.height}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
