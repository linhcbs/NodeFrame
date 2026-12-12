import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Search } from 'lucide-react';
import { fetchPublicCollections } from '../lib/api.ts';
import type { PublicCollection } from '../types.ts';
import { ImageWithFallback } from '../components/ImageWithFallback.tsx';

export function CollectionsPage() {
  const [collections, setCollections] = useState<PublicCollection[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'Collections — NodeFrame';
  }, []);

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setLoading(true);
      fetchPublicCollections(query)
        .then((items) => {
          if (!cancelled) {
            setCollections(items);
            setError(null);
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setError(err instanceof Error ? err.message : 'Failed to load collections.');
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
          <h1 className="text-3xl font-bold tracking-tight text-white">Collections</h1>
          <p className="mt-1.5 text-sm text-[#C5D2E8]">
            Browse themed avatar frame collections shared by creators and organizers.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#91B3F5]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search collections..."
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
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              className="h-72 animate-pulse rounded-xl border border-[#314E7E] bg-[#172F57]"
            />
          ))}
        </div>
      ) : collections.length === 0 ? (
        <div className="mt-8 rounded-xl border border-[#314E7E] bg-[#172F57] p-12 text-center">
          <p className="text-base font-semibold text-white">No collections matched your search</p>
          <p className="mt-1 text-sm text-[#C5D2E8]">
            Try a different keyword or create a new collection from your dashboard.
          </p>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
          {collections.map((col) => (
            <Link
              key={col.id}
              to={`/collections/${col.slug}`}
              className="group flex flex-col overflow-hidden rounded-xl border border-[#314E7E] bg-[#172F57] transition-colors hover:border-[#91B3F5]"
            >
              <div className="aspect-video w-full overflow-hidden border-b border-white/10">
                <ImageWithFallback
                  src={col.coverImageUrl}
                  alt={`${col.name} cover`}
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
                <h2 className="mt-2 text-lg font-bold text-white group-hover:text-[#91B3F5]">
                  {col.name}
                </h2>
                <p className="mt-1.5 line-clamp-2 flex-1 text-sm text-[#C5D2E8]">
                  {col.description || 'Browse and apply frames from this collection.'}
                </p>
                <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-white">
                  Open collection
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
