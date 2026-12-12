import { Link } from 'react-router-dom';

export function Footer() {
  return (
    <footer className="border-t border-white/10 bg-[#0C0F14] text-[#C5D2E8]">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div className="flex flex-col gap-1">
          <Link to="/" className="font-brand text-lg font-bold italic text-white">
            NodeFrame
          </Link>
          <p className="text-xs text-[#9BB0D4]">
            Custom avatar frames and themed collections. Participant photos stay on your device.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-6 text-sm">
          <Link to="/collections" className="hover:text-white">
            Collections
          </Link>
          <Link to="/frames" className="hover:text-white">
            Frames
          </Link>
          <Link to="/create" className="hover:text-white">
            Create Frame
          </Link>
          <Link to="/dashboard" className="hover:text-white">
            Dashboard
          </Link>
        </div>
      </div>
    </footer>
  );
}
