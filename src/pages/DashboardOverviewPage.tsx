import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ImageIcon, Layers, Plus } from 'lucide-react';
import { ProtectedGate } from '../components/ProtectedGate.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { fetchCreatorAnalytics, fetchCreatorCollections, fetchCreatorFrames } from '../lib/api.ts';
import type { CreatorAnalytics, CreatorCollection, CreatorFrame } from '../types.ts';
import { ImageWithFallback } from '../components/ImageWithFallback.tsx';

export function DashboardOverviewPage() {
  const { user, profile, updateDisplayName } = useAuth();
  const [frames, setFrames] = useState<CreatorFrame[]>([]);
  const [collections, setCollections] = useState<CreatorCollection[]>([]);
  const [analytics, setAnalytics] = useState<CreatorAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [displayNameInput, setDisplayNameInput] = useState('');
  const [savingName, setSavingName] = useState(false);

  useEffect(() => {
    document.title = 'Creator Dashboard — NodeFrame';
  }, []);

  useEffect(() => {
    if (profile?.displayName) {
      setDisplayNameInput(profile.displayName);
    }
  }, [profile]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    setLoading(true);
    Promise.all([fetchCreatorFrames(), fetchCreatorCollections(), fetchCreatorAnalytics()])
      .then(([f, c, a]) => {
        if (!cancelled) {
          setFrames(f);
          setCollections(c);
          setAnalytics(a);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const handleSaveName = async (e: FormEvent) => {
    e.preventDefault();
    if (displayNameInput.trim().length < 2) return;
    setSavingName(true);
    try {
      await updateDisplayName(displayNameInput.trim());
    } finally {
      setSavingName(false);
    }
  };

  const totalViews = analytics?.totalViews ?? frames.reduce((sum, f) => sum + f.viewCount, 0);
  const totalDownloads =
    analytics?.totalDownloads ?? frames.reduce((sum, f) => sum + f.downloadCount, 0);
  const conversionRate =
    analytics?.conversionRate ??
    (totalViews > 0 ? Math.round((totalDownloads / totalViews) * 1000) / 10 : 0);

  const maxDailyActivity = Math.max(
    1,
    ...(analytics?.dailySeries.map((d) => Math.max(d.views, d.downloads)) ?? [1]),
  );

  return (
    <ProtectedGate
      title="Creator Dashboard"
      description="Sign in to monitor frame views and downloads, manage your frames, and organize collections."
    >
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-white">Creator Dashboard</h1>
            <p className="mt-1.5 text-sm text-[#C5D2E8]">
              Monitor public frame engagement, manage published frames, and organize collections.
            </p>
          </div>
          <Link
            to="/create"
            className="inline-flex items-center gap-2 rounded-md bg-white px-4 py-2.5 text-sm font-semibold text-[#0C0F14] hover:bg-[#EAF1FF]"
          >
            <Plus className="h-4 w-4" />
            New Frame
          </Link>
        </div>

        {/* Summary Engagement Stats */}
        <div className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-xl border border-[#314E7E] bg-[#172F57] p-5">
            <p className="text-2xl font-bold text-white tabular-nums">
              {loading ? '—' : totalViews.toLocaleString()}
            </p>
            <p className="mt-1 text-xs text-[#C5D2E8]">total frame views</p>
          </div>
          <div className="rounded-xl border border-[#314E7E] bg-[#172F57] p-5">
            <p className="text-2xl font-bold text-[#91B3F5] tabular-nums">
              {loading ? '—' : totalDownloads.toLocaleString()}
            </p>
            <p className="mt-1 text-xs text-[#C5D2E8]">total avatar downloads</p>
          </div>
          <div className="rounded-xl border border-[#314E7E] bg-[#172F57] p-5">
            <p className="text-2xl font-bold text-white tabular-nums">
              {loading ? '—' : `${conversionRate}%`}
            </p>
            <p className="mt-1 text-xs text-[#C5D2E8]">view-to-download rate</p>
          </div>
          <div className="rounded-xl border border-[#314E7E] bg-[#172F57] p-5">
            <p className="text-2xl font-bold text-white tabular-nums">
              {loading ? '—' : `${frames.length} / ${collections.length}`}
            </p>
            <p className="mt-1 text-xs text-[#C5D2E8]">frames / collections</p>
          </div>
        </div>

        {/* Analytics Breakdown */}
        <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* 7-Day Activity */}
          <div className="rounded-xl border border-[#314E7E] bg-[#172F57] p-6 lg:col-span-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-white">7-Day Frame Activity</h2>
              <span className="text-xs text-[#C5D2E8]">Views / Downloads</span>
            </div>

            {loading ? (
              <div className="mt-5 h-44 animate-pulse rounded-lg bg-[#203D6D]" />
            ) : analytics ? (
              <div className="mt-5 space-y-3">
                {analytics.dailySeries.map((day) => {
                  const viewWidth = Math.round((day.views / maxDailyActivity) * 100);
                  const dlWidth = Math.round((day.downloads / maxDailyActivity) * 100);
                  const label = new Date(`${day.date}T00:00:00Z`).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    timeZone: 'UTC',
                  });

                  return (
                    <div key={day.date} className="grid grid-cols-12 items-center gap-3 text-xs">
                      <span className="col-span-3 font-mono-tabular text-[#C5D2E8]">{label}</span>
                      <div className="col-span-6 space-y-1">
                        <div className="h-2 w-full overflow-hidden rounded bg-[#0C0F14]/70">
                          <div
                            className="h-full rounded bg-[#91B3F5]"
                            style={{ width: `${viewWidth}%` }}
                          />
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded bg-[#0C0F14]/70">
                          <div
                            className="h-full rounded bg-white"
                            style={{ width: `${dlWidth}%` }}
                          />
                        </div>
                      </div>
                      <span className="col-span-3 text-right font-mono-tabular text-white">
                        {day.views} / {day.downloads}
                      </span>
                    </div>
                  );
                })}
                <div className="mt-3 flex items-center gap-5 border-t border-white/10 pt-3 text-xs text-[#C5D2E8]">
                  <span className="inline-flex items-center gap-2">
                    <span className="inline-block h-2 w-4 rounded bg-[#91B3F5]" />
                    Views
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <span className="inline-block h-2 w-4 rounded bg-white" />
                    Downloads
                  </span>
                </div>
              </div>
            ) : null}
          </div>

          {/* Top Frames Table */}
          <div className="rounded-xl border border-[#314E7E] bg-[#172F57] p-6 lg:col-span-7">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-white">Frame Engagement</h2>
              <Link
                to="/dashboard/frames"
                className="text-xs font-semibold text-[#91B3F5] hover:text-white"
              >
                All frames →
              </Link>
            </div>

            {loading ? (
              <div className="mt-5 h-44 animate-pulse rounded-lg bg-[#203D6D]" />
            ) : !analytics || analytics.topFrames.length === 0 ? (
              <div className="mt-6 rounded-lg border border-white/10 bg-[#203D6D]/50 p-8 text-center">
                <p className="text-sm font-medium text-white">No frame engagement data yet</p>
                <p className="mt-1 text-xs text-[#C5D2E8]">
                  Publish a frame and share its public link to start tracking views and downloads.
                </p>
              </div>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-white/10 text-xs text-[#C5D2E8]">
                      <th className="py-2.5 pr-3 font-medium">Frame</th>
                      <th className="px-3 py-2.5 text-right font-medium">Views</th>
                      <th className="px-3 py-2.5 text-right font-medium">Downloads</th>
                      <th className="pl-3 py-2.5 text-right font-medium">Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {analytics.topFrames.map((item) => {
                      const rate =
                        item.viewCount > 0
                          ? `${Math.round((item.downloadCount / item.viewCount) * 1000) / 10}%`
                          : '—';
                      return (
                        <tr key={item.id} className="hover:bg-white/5">
                          <td className="py-3 pr-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="h-9 w-9 shrink-0 overflow-hidden rounded border border-white/10 alpha-checkerboard p-0.5">
                                <ImageWithFallback
                                  src={item.imageUrl}
                                  alt={item.name}
                                  className="h-full w-full object-contain"
                                />
                              </div>
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-white">{item.name}</p>
                                <p className="truncate font-mono-tabular text-xs text-[#9BB0D4]">
                                  /frame/{item.slug}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-3 text-right font-mono-tabular text-white">
                            {item.viewCount.toLocaleString()}
                          </td>
                          <td className="px-3 py-3 text-right font-mono-tabular text-[#91B3F5]">
                            {item.downloadCount.toLocaleString()}
                          </td>
                          <td className="pl-3 py-3 text-right font-mono-tabular text-[#C5D2E8]">
                            {rate}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Quick Management Cards */}
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
          <Link
            to="/dashboard/frames"
            className="group rounded-xl border border-[#314E7E] bg-[#172F57] p-6 transition-colors hover:border-[#91B3F5]"
          >
            <ImageIcon className="h-6 w-6 text-[#91B3F5]" />
            <h2 className="mt-3 text-xl font-bold text-white group-hover:text-[#91B3F5]">
              Manage My Frames
            </h2>
            <p className="mt-1.5 text-sm text-[#C5D2E8]">
              Search, edit metadata, replace transparent PNG overlays, toggle visibility, or copy share links.
            </p>
            <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-white">
              Open Frame Manager
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </span>
          </Link>

          <Link
            to="/dashboard/collections"
            className="group rounded-xl border border-[#314E7E] bg-[#172F57] p-6 transition-colors hover:border-[#91B3F5]"
          >
            <Layers className="h-6 w-6 text-[#91B3F5]" />
            <h2 className="mt-3 text-xl font-bold text-white group-hover:text-[#91B3F5]">
              Manage My Collections
            </h2>
            <p className="mt-1.5 text-sm text-[#C5D2E8]">
              Group multiple existing frames under a shared campaign URL, reorder gallery order, and manage covers.
            </p>
            <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-white">
              Open Collection Manager
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </span>
          </Link>
        </div>

        {/* Account Profile Card */}
        <div className="mt-8 rounded-xl border border-[#314E7E] bg-[#172F57] p-6">
          <h2 className="text-lg font-bold text-white">Creator Profile</h2>
          <p className="mt-1 text-sm text-[#C5D2E8]">
            This display name appears publicly on your frames and collections.
          </p>
          <form onSubmit={handleSaveName} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1 max-w-md">
              <label htmlFor="creator-display-name" className="block text-xs font-medium text-[#C5D2E8]">
                Display Name
              </label>
              <input
                id="creator-display-name"
                type="text"
                minLength={2}
                maxLength={80}
                required
                value={displayNameInput}
                onChange={(e) => setDisplayNameInput(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#3B5C92] bg-[#0C0F14]/70 px-3.5 py-2.5 text-sm text-white focus:border-[#91B3F5] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={savingName}
              className="rounded-md bg-white px-4 py-2.5 text-sm font-semibold text-[#0C0F14] hover:bg-[#EAF1FF] disabled:opacity-50"
            >
              {savingName ? 'Saving...' : 'Save Name'}
            </button>
          </form>
        </div>
      </div>
    </ProtectedGate>
  );
}
