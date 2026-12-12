import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { ArrowUpRight, ChevronDown, LogOut, Menu, LayoutDashboard, Layers, Image as ImageIcon, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';

function getInitials(name?: string | null, email?: string | null): string {
  const source = (name || email || 'U').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function Navbar() {
  const { user, profile, loading, openAuthModal, signOut } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const location = useLocation();

  useEffect(() => {
    setMenuOpen(false);
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const metadataName =
    typeof user?.user_metadata?.full_name === 'string'
      ? user.user_metadata.full_name
      : typeof user?.user_metadata?.name === 'string'
        ? user.user_metadata.name
        : null;
  const displayName = profile?.displayName || metadataName || user?.email || 'Creator';
  const initials = getInitials(profile?.displayName || metadataName, user?.email);

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-150 ${
      isActive
        ? 'text-white underline underline-offset-8 decoration-2 decoration-[#91B3F5]'
        : 'text-[#C5D2E8] hover:text-white hover:underline hover:underline-offset-8 hover:decoration-[#91B3F5]/60'
    }`;

  return (
    <header className="sticky top-0 z-40 w-full border-b border-white/10 bg-[#0C0F14]">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Single text element wordmark */}
        <Link
          to="/"
          className="font-brand text-xl font-bold italic tracking-tight text-white whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#91B3F5]"
        >
          NodeFrame
        </Link>

        {/* Zone 2: Concise single-line navigation links */}
        <nav aria-label="Primary" className="hidden md:flex items-center gap-5 lg:gap-7">
          <NavLink to="/" end className={navLinkClass}>
            Home
          </NavLink>
          <NavLink to="/collections" className={navLinkClass}>
            Collections
          </NavLink>
          <NavLink to="/create" className={navLinkClass}>
            Create Frame
          </NavLink>
          {user ? (
            <>
              <NavLink to="/dashboard/frames" className={navLinkClass}>
                My Frames
              </NavLink>
              <NavLink to="/dashboard/collections" className={navLinkClass}>
                My Collections
              </NavLink>
            </>
          ) : (
            <NavLink to="/frames" className={navLinkClass}>
              Frames
            </NavLink>
          )}
          <a
            href="https://www.thenodersptnk.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-sm font-medium text-[#C5D2E8] transition-colors duration-150 hover:text-white hover:underline hover:underline-offset-8 hover:decoration-[#91B3F5]/60 whitespace-nowrap shrink-0"
          >
            <span>The Noders PTNK</span>
            <ArrowUpRight className="h-3.5 w-3.5 opacity-80" aria-hidden="true" />
          </a>
        </nav>

        {/* Zone 3: Single primary auth/account action */}
        <div className="flex items-center gap-3 shrink-0">
          {loading ? (
            <div className="h-9 w-24 rounded-md bg-white/10" />
          ) : user ? (
            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                className="flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm font-medium text-white transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[#91B3F5] whitespace-nowrap shrink-0"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#254984] text-xs font-semibold text-white">
                  {initials}
                </span>
                <span className="hidden sm:inline max-w-[140px] truncate">{displayName}</span>
                <ChevronDown className="h-4 w-4 text-[#C5D2E8]" />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-56 rounded-lg border border-[#314E7E] bg-[#0C0F14] py-1.5 shadow-xl"
                >
                  <div className="border-b border-white/10 px-4 py-2.5">
                    <p className="truncate text-sm font-semibold text-white">{displayName}</p>
                    <p className="truncate text-xs text-[#C5D2E8]">{user.email}</p>
                  </div>
                  <Link
                    to="/dashboard"
                    role="menuitem"
                    className="flex items-center gap-2.5 px-4 py-2 text-sm text-[#C5D2E8] hover:bg-[#172F57] hover:text-white"
                  >
                    <LayoutDashboard className="h-4 w-4" />
                    Creator Dashboard
                  </Link>
                  <Link
                    to="/dashboard/frames"
                    role="menuitem"
                    className="flex items-center gap-2.5 px-4 py-2 text-sm text-[#C5D2E8] hover:bg-[#172F57] hover:text-white"
                  >
                    <ImageIcon className="h-4 w-4" />
                    My Frames
                  </Link>
                  <Link
                    to="/dashboard/collections"
                    role="menuitem"
                    className="flex items-center gap-2.5 px-4 py-2 text-sm text-[#C5D2E8] hover:bg-[#172F57] hover:text-white"
                  >
                    <Layers className="h-4 w-4" />
                    My Collections
                  </Link>
                  <div className="my-1 border-t border-white/10" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => signOut()}
                    className="flex w-full items-center gap-2.5 px-4 py-2 text-left text-sm text-red-300 hover:bg-red-950/50 hover:text-red-200"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => openAuthModal('signin')}
                className="rounded-md px-3 py-2 text-sm font-medium text-[#C5D2E8] transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#91B3F5] whitespace-nowrap shrink-0"
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => openAuthModal('signup')}
                className="rounded-md bg-white px-4 py-2 text-sm font-semibold text-[#0C0F14] transition-colors hover:bg-[#EAF1FF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#91B3F5] whitespace-nowrap shrink-0"
              >
                Sign up
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-md text-[#C5D2E8] hover:bg-white/10 hover:text-white md:hidden"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile navigation drawer */}
      {mobileOpen && (
        <nav
          aria-label="Mobile navigation"
          className="border-t border-white/10 bg-[#0C0F14] px-4 py-4 md:hidden"
        >
          <div className="flex flex-col gap-2">
            <NavLink to="/" end className="rounded-md px-3 py-2 text-sm font-medium text-[#C5D2E8] hover:bg-[#172F57] hover:text-white">
              Home
            </NavLink>
            <NavLink to="/collections" className="rounded-md px-3 py-2 text-sm font-medium text-[#C5D2E8] hover:bg-[#172F57] hover:text-white">
              Collections
            </NavLink>
            <NavLink to="/frames" className="rounded-md px-3 py-2 text-sm font-medium text-[#C5D2E8] hover:bg-[#172F57] hover:text-white">
              Frames
            </NavLink>
            <NavLink to="/create" className="rounded-md px-3 py-2 text-sm font-medium text-[#C5D2E8] hover:bg-[#172F57] hover:text-white">
              Create Frame
            </NavLink>
            {user && (
              <>
                <NavLink to="/dashboard/frames" className="rounded-md px-3 py-2 text-sm font-medium text-[#C5D2E8] hover:bg-[#172F57] hover:text-white">
                  My Frames
                </NavLink>
                <NavLink to="/dashboard/collections" className="rounded-md px-3 py-2 text-sm font-medium text-[#C5D2E8] hover:bg-[#172F57] hover:text-white">
                  My Collections
                </NavLink>
              </>
            )}
            <a
              href="https://www.thenodersptnk.com/"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setMobileOpen(false)}
              className="inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-sm font-medium text-[#C5D2E8] hover:bg-[#172F57] hover:text-white"
            >
              <span>The Noders PTNK</span>
              <ArrowUpRight className="h-3.5 w-3.5 opacity-80" aria-hidden="true" />
            </a>
          </div>
        </nav>
      )}
    </header>
  );
}
