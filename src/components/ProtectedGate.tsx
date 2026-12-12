import type { ReactNode } from 'react';
import { LogIn } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';

export function ProtectedGate({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  const { user, loading, openAuthModal } = useAuth();

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="h-48 animate-pulse rounded-xl border border-[#314E7E] bg-[#172F57]" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 sm:px-6">
        <div className="rounded-xl border border-[#314E7E] bg-[#172F57] p-8 text-center">
          <h1 className="text-2xl font-bold tracking-tight text-white">{title}</h1>
          <p className="mt-3 text-sm leading-relaxed text-[#C5D2E8]">{description}</p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => openAuthModal('signin')}
              className="inline-flex items-center gap-2 rounded-lg bg-white px-5 py-2.5 text-sm font-semibold text-[#0C0F14] transition-colors hover:bg-[#EAF1FF]"
            >
              <LogIn className="h-4 w-4" />
              Sign in
            </button>
            <button
              type="button"
              onClick={() => openAuthModal('signup')}
              className="inline-flex items-center gap-2 rounded-lg border border-[#47689E] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#122647]"
            >
              Create account
            </button>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
