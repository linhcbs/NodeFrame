import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';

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
          <p className="text-xs text-[#9BB0D4]">
            Created by{' '}
            <a
              href="https://github.com/linhcbs"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-[#C5D2E8] underline-offset-4 hover:text-white hover:underline"
            >
              linhcbs
            </a>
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
          <a
            href="https://github.com/linhcbs/NodeFrame"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 hover:text-white"
          >
            <span>GitHub</span>
            <ArrowUpRight className="h-3.5 w-3.5 opacity-80" aria-hidden="true" />
          </a>
        </div>
      </div>
    </footer>
  );
}
