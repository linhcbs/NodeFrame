import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Eye, EyeOff, Loader2, MailCheck, X } from 'lucide-react';
import {
  resendSignUpConfirmation,
  sendPasswordResetEmail,
  signInWithEmail,
  signUpWithEmail,
  updateAccountPassword,
} from '../lib/supabase.ts';
import { useToast } from '../context/ToastContext.tsx';

export type AuthModalMode = 'signin' | 'signup' | 'forgot' | 'recovery';

interface AuthModalProps {
  isOpen: boolean;
  mode: AuthModalMode;
  onModeChange: (mode: AuthModalMode) => void;
  onClose: () => void;
}

export function AuthModal({ isOpen, mode, onModeChange, onClose }: AuthModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const { showToast } = useToast();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmationEmail, setConfirmationEmail] = useState<string | null>(null);
  const [resetSentEmail, setResetSentEmail] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = '';
      onClose();
    };

    dialog.addEventListener('close', handleClose);
    return () => {
      dialog.removeEventListener('close', handleClose);
    };
  }, [onClose]);

  // Fallback light-dismiss for browsers without <dialog closedby> support (e.g. Safari)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };

    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener('pointerdown', onPointerDown);
    dialog.addEventListener('pointerup', onPointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointerup', onPointerUp);
    };
  }, []);

  const switchMode = (nextMode: AuthModalMode) => {
    setErrorMsg(null);
    setConfirmationEmail(null);
    setResetSentEmail(null);
    setPassword('');
    setShowPassword(false);
    onModeChange(nextMode);
  };

  const handleSignInSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await signInWithEmail(email, password);
      setPassword('');
      showToast('Signed in to your creator account.');
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid email or password.';
      setErrorMsg(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignUpSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);
    setConfirmationEmail(null);
    setSubmitting(true);
    try {
      const result = await signUpWithEmail(email, password, fullName);
      if (result.alreadyRegistered) {
        setErrorMsg('An account with this email already exists. Try signing in instead.');
        return;
      }
      if (result.needsEmailConfirmation) {
        setConfirmationEmail(email.trim());
        setPassword('');
        return;
      }
      setPassword('');
      showToast('Account created and signed in.');
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to create account.';
      setErrorMsg(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendConfirmation = async () => {
    if (!confirmationEmail) return;
    setErrorMsg(null);
    setResending(true);
    try {
      await resendSignUpConfirmation(confirmationEmail);
      showToast('Confirmation email sent again.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to resend confirmation email.';
      setErrorMsg(msg);
    } finally {
      setResending(false);
    }
  };

  const handleForgotSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);
    setResetSentEmail(null);
    setSubmitting(true);
    try {
      await sendPasswordResetEmail(email);
      setResetSentEmail(email.trim());
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to send reset email.';
      setErrorMsg(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRecoverySubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await updateAccountPassword(password);
      setPassword('');
      showToast('Your password has been updated.');
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to update password.';
      setErrorMsg(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const headingText =
    mode === 'signup'
      ? 'Create your creator account'
      : mode === 'forgot'
        ? 'Reset your password'
        : mode === 'recovery'
          ? 'Choose a new password'
          : 'Sign in to NodeFrame';

  const subtitleText =
    mode === 'signup'
      ? 'Create frames, organize collections, and track avatar downloads.'
      : mode === 'forgot'
        ? 'Enter your account email and we will send you a reset link.'
        : mode === 'recovery'
          ? 'Enter a new password for your NodeFrame account.'
          : 'Access your frames, collections, and analytics.';

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      {...({ closedby: 'any' } as Record<string, string>)}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-[#314E7E] bg-[#172F57] p-0 text-white shadow-2xl"
    >
      <div className="p-6 sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 id={titleId} className="text-xl font-bold tracking-tight text-white">
              {headingText}
            </h1>
            <p className="mt-1 text-sm text-[#C5D2E8]">{subtitleText}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close authentication dialog"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#C5D2E8] transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-[#91B3F5]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {(mode === 'signin' || mode === 'signup') && (
          <div className="mt-5 grid grid-cols-2 rounded-lg border border-[#314E7E] bg-[#122647] p-1">
            <button
              type="button"
              onClick={() => switchMode('signin')}
              aria-pressed={mode === 'signin'}
              className={`rounded-md py-2 text-sm font-semibold transition-colors ${mode === 'signin'
                ? 'bg-[#254984] text-white shadow-sm'
                : 'text-[#C5D2E8] hover:text-white'
                }`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => switchMode('signup')}
              aria-pressed={mode === 'signup'}
              className={`rounded-md py-2 text-sm font-semibold transition-colors ${mode === 'signup'
                ? 'bg-[#254984] text-white shadow-sm'
                : 'text-[#C5D2E8] hover:text-white'
                }`}
            >
              Sign up
            </button>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-red-400/40 bg-red-950/60 px-3.5 py-2.5 text-sm text-red-200"
          >
            {errorMsg}
          </div>
        )}

        {confirmationEmail && mode === 'signup' && (
          <div className="mt-4 rounded-lg border border-[#91B3F5]/40 bg-[#122647] p-4 text-sm text-[#EAF1FF]">
            <div className="flex items-start gap-2.5">
              <MailCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#91B3F5]" />
              <div>
                <p className="font-semibold text-white">Check your email</p>
                <p className="mt-1 text-[#C5D2E8]">
                  We sent a confirmation link to <span className="font-medium text-white">{confirmationEmail}</span>.
                  Open the link to finish creating your account.
                </p>
                <p className="mt-1.5 text-xs text-[#9BB2D6]">
                  If you don&apos;t see it in your inbox, please check your <span className="font-medium text-white">Spam</span> or <span className="font-medium text-white">Bin / Trash</span> folder.
                </p>
                <button
                  type="button"
                  disabled={resending}
                  onClick={handleResendConfirmation}
                  className="mt-3 text-xs font-semibold text-[#91B3F5] underline underline-offset-4 hover:text-white disabled:opacity-60"
                >
                  {resending ? 'Sending...' : 'Resend confirmation email'}
                </button>
              </div>
            </div>
          </div>
        )}

        {resetSentEmail && mode === 'forgot' && (
          <div className="mt-4 rounded-lg border border-[#91B3F5]/40 bg-[#122647] p-4 text-sm text-[#EAF1FF]">
            <p className="font-semibold text-white">Reset link sent</p>
            <p className="mt-1 text-[#C5D2E8]">
              If an account exists for <span className="font-medium text-white">{resetSentEmail}</span>,
              you will receive a password reset link shortly.
            </p>
            <p className="mt-1.5 text-xs text-[#9BB2D6]">
              If it doesn&apos;t appear in your inbox, please check your <span className="font-medium text-white">Spam</span> or <span className="font-medium text-white">Bin / Trash</span> folder.
            </p>
          </div>
        )}

        {mode === 'signin' && (
          <form onSubmit={handleSignInSubmit} className="mt-5 space-y-4">
            <div>
              <label htmlFor="signin-email" className="block text-xs font-medium text-[#C5D2E8]">
                Email address
              </label>
              <input
                id="signin-email"
                name="email"
                type="email"
                autoComplete="username"
                spellCheck={false}
                enterKeyHint="next"
                required
                autoFocus
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-1.5 w-full rounded-lg border border-[#314E7E] bg-[#0C0F14]/70 px-3.5 py-2.5 text-sm text-white placeholder:text-[#7E96BE] focus:border-[#91B3F5] focus:outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="signin-password" className="block text-xs font-medium text-[#C5D2E8]">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => switchMode('forgot')}
                  className="text-xs font-medium text-[#91B3F5] hover:text-white"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative mt-1.5">
                <input
                  id="signin-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  enterKeyHint="done"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded-lg border border-[#314E7E] bg-[#0C0F14]/70 py-2.5 pr-10 pl-3.5 text-sm text-white placeholder:text-[#7E96BE] focus:border-[#91B3F5] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-[#C5D2E8] hover:text-white"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-[#0C0F14] transition-colors hover:bg-[#EAF1FF] disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Sign in
            </button>

            <p className="text-center text-xs text-[#9BB2D6]">
              Can&apos;t find a verification or reset email? Check your <span className="font-medium text-[#EAF1FF]">Spam</span> or <span className="font-medium text-[#EAF1FF]">Bin / Trash</span> folder.
            </p>
          </form>
        )}

        {mode === 'signup' && !confirmationEmail && (
          <form onSubmit={handleSignUpSubmit} className="mt-5 space-y-4">
            <div>
              <label htmlFor="signup-name" className="block text-xs font-medium text-[#C5D2E8]">
                Creator display name <span className="text-[#7E96BE]">(optional)</span>
              </label>
              <input
                id="signup-name"
                name="full-name"
                type="text"
                autoComplete="name"
                enterKeyHint="next"
                maxLength={80}
                autoFocus
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="The Noders"
                className="mt-1.5 w-full rounded-lg border border-[#314E7E] bg-[#0C0F14]/70 px-3.5 py-2.5 text-sm text-white placeholder:text-[#7E96BE] focus:border-[#91B3F5] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="signup-email" className="block text-xs font-medium text-[#C5D2E8]">
                Email address
              </label>
              <input
                id="signup-email"
                name="email"
                type="email"
                autoComplete="username"
                spellCheck={false}
                enterKeyHint="next"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-1.5 w-full rounded-lg border border-[#314E7E] bg-[#0C0F14]/70 px-3.5 py-2.5 text-sm text-white placeholder:text-[#7E96BE] focus:border-[#91B3F5] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="signup-password" className="block text-xs font-medium text-[#C5D2E8]">
                Password
              </label>
              <div className="relative mt-1.5">
                <input
                  id="signup-password"
                  name="new-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  enterKeyHint="done"
                  minLength={6}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full rounded-lg border border-[#314E7E] bg-[#0C0F14]/70 py-2.5 pr-10 pl-3.5 text-sm text-white placeholder:text-[#7E96BE] focus:border-[#91B3F5] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-[#C5D2E8] hover:text-white"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-[#0C0F14] transition-colors hover:bg-[#EAF1FF] disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Create account
            </button>

            <p className="text-center text-xs text-[#9BB2D6]">
              After signing up, check your <span className="font-medium text-[#EAF1FF]">Spam</span> or <span className="font-medium text-[#EAF1FF]">Bin / Trash</span> folder if the confirmation email doesn&apos;t appear in your inbox.
            </p>
          </form>
        )}

        {mode === 'forgot' && (
          <form onSubmit={handleForgotSubmit} className="mt-5 space-y-4">
            <div>
              <label htmlFor="forgot-email" className="block text-xs font-medium text-[#C5D2E8]">
                Email address
              </label>
              <input
                id="forgot-email"
                name="email"
                type="email"
                autoComplete="username"
                spellCheck={false}
                enterKeyHint="done"
                required
                autoFocus
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-1.5 w-full rounded-lg border border-[#314E7E] bg-[#0C0F14]/70 px-3.5 py-2.5 text-sm text-white placeholder:text-[#7E96BE] focus:border-[#91B3F5] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-[#0C0F14] transition-colors hover:bg-[#EAF1FF] disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Send reset link
            </button>

            <button
              type="button"
              onClick={() => switchMode('signin')}
              className="w-full text-center text-xs font-medium text-[#C5D2E8] hover:text-white"
            >
              Back to Sign in
            </button>
          </form>
        )}

        {mode === 'recovery' && (
          <form onSubmit={handleRecoverySubmit} className="mt-5 space-y-4">
            <div>
              <label htmlFor="recovery-password" className="block text-xs font-medium text-[#C5D2E8]">
                New password
              </label>
              <div className="relative mt-1.5">
                <input
                  id="recovery-password"
                  name="new-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  enterKeyHint="done"
                  minLength={6}
                  required
                  autoFocus
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full rounded-lg border border-[#314E7E] bg-[#0C0F14]/70 py-2.5 pr-10 pl-3.5 text-sm text-white placeholder:text-[#7E96BE] focus:border-[#91B3F5] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-[#C5D2E8] hover:text-white"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-[#0C0F14] transition-colors hover:bg-[#EAF1FF] disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Update password
            </button>
          </form>
        )}

      </div>
    </dialog>
  );
}
