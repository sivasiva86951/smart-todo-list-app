import React, { useState } from 'react';
import { AuthSession } from '../utils/storage';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (session: AuthSession) => void;
  promptMessage?: string | null;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  promptMessage,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: mode,
          email,
          password,
          name: mode === 'register' ? name : undefined,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        session?: AuthSession;
        error?: string;
      };
      if (!res.ok || !data.session) {
        setError(data.error || 'Authentication failed.');
      } else {
        onSuccess(data.session);
        onClose();
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = () => {
    setError(null);
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
    if (!clientId) {
      setError(
        'Google Sign-In needs VITE_GOOGLE_CLIENT_ID configured in Vercel. You can sign in with Email & Password right now!'
      );
      return;
    }

    const loadScript = () =>
      new Promise<void>((resolve, reject) => {
        if (window.google?.accounts?.oauth2) return resolve();
        const s = document.createElement('script');
        s.src = 'https://accounts.google.com/gsi/client';
        s.async = true;
        s.onload = () => resolve();
        s.onerror = () => reject(new Error('Failed to load Google Sign-In'));
        document.head.appendChild(s);
      });

    setLoading(true);
    loadScript()
      .then(() => {
        const client = window.google!.accounts!.oauth2!.initTokenClient({
          client_id: clientId,
          scope: 'openid email profile',
          callback: async (resp) => {
            if (!resp.access_token) {
              setLoading(false);
              setError(resp.error || 'Google sign-in cancelled.');
              return;
            }
            try {
              const res = await fetch('/api/auth', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  action: 'google',
                  googleAccessToken: resp.access_token,
                }),
              });
              const data = (await res.json()) as {
                session?: AuthSession;
                error?: string;
              };
              if (!res.ok || !data.session) {
                setError(data.error || 'Google sign-in failed.');
              } else {
                onSuccess(data.session);
                onClose();
              }
            } catch {
              setError('Network error during Google sign-in.');
            } finally {
              setLoading(false);
            }
          },
        });
        client.requestAccessToken({ prompt: 'select_account' });
      })
      .catch((err) => {
        setLoading(false);
        setError(err instanceof Error ? err.message : 'Google Sign-In failed');
      });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs sm:items-center sm:p-4">
      <div
        className="animate-slide-up w-full rounded-t-3xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/70 p-6 shadow-2xl sm:max-w-md sm:rounded-2xl flex flex-col gap-5"
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary">
              <span className="material-symbols-outlined text-[20px]">
                task_alt
              </span>
            </span>
            <div>
              <h2 className="font-headline text-lg font-bold">
                Sync Across Devices
              </h2>
              <p className="text-xs text-light-on-surface-variant">
                7-day secure session • Same email syncs everywhere
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-light-surface-container-low dark:bg-dark-surface-container"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        {/* Contextual Sign-in Prompt */}
        {promptMessage && (
          <div className="rounded-xl bg-light-primary-fixed/40 dark:bg-dark-primary-container/25 border border-light-primary/30 px-3.5 py-2.5 text-xs font-medium text-light-on-surface dark:text-dark-on-surface flex items-center gap-2">
            <span className="material-symbols-outlined text-[16px] text-light-primary dark:text-dark-primary shrink-0">
              lock_open
            </span>
            <span>{promptMessage}</span>
          </div>
        )}

        {/* Mode Tabs */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`py-2 rounded-lg font-label text-xs font-semibold transition-colors ${
              mode === 'login'
                ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high shadow-xs'
                : 'text-light-on-surface-variant'
            }`}
          >
            Sign in
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`py-2 rounded-lg font-label text-xs font-semibold transition-colors ${
              mode === 'register'
                ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high shadow-xs'
                : 'text-light-on-surface-variant'
            }`}
          >
            Create account
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
          {mode === 'register' && (
            <label className="flex flex-col gap-1">
              <span className="font-label text-xs font-semibold">Name</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Siva"
                className="rounded-xl border border-light-outline-variant/70 bg-light-surface-container-low dark:bg-dark-surface-container px-3.5 py-2.5 text-sm outline-none focus:border-light-primary"
              />
            </label>
          )}

          <label className="flex flex-col gap-1">
            <span className="font-label text-xs font-semibold">
              Email address
            </span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@gmail.com"
              className="rounded-xl border border-light-outline-variant/70 bg-light-surface-container-low dark:bg-dark-surface-container px-3.5 py-2.5 text-sm outline-none focus:border-light-primary"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-label text-xs font-semibold">Password</span>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Min 6 characters"
              className="rounded-xl border border-light-outline-variant/70 bg-light-surface-container-low dark:bg-dark-surface-container px-3.5 py-2.5 text-sm outline-none focus:border-light-primary"
            />
          </label>

          {error && (
            <p className="rounded-xl bg-light-error-container/50 px-3 py-2 text-xs font-medium text-light-error dark:text-dark-error">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-light-primary dark:bg-dark-primary py-2.5 font-label text-sm font-semibold text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container transition-colors disabled:opacity-50"
          >
            {loading
              ? 'Please wait...'
              : mode === 'login'
                ? 'Sign in with Email'
                : 'Create SmartTodo Account'}
          </button>
        </form>

        <div className="flex items-center gap-3">
          <span className="flex-1 h-px bg-light-outline-variant/50" />
          <span className="font-label text-[11px] text-light-on-surface-variant">
            or continue with
          </span>
          <span className="flex-1 h-px bg-light-outline-variant/50" />
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={handleGoogleSignIn}
          className="w-full rounded-xl border border-light-outline-variant/70 bg-light-surface-container-low dark:bg-dark-surface-container py-2.5 font-label text-sm font-semibold flex items-center justify-center gap-2 hover:bg-light-surface-container transition-colors"
        >
          <span className="material-symbols-outlined text-[18px]">passkey</span>
          <span>Continue with Google</span>
        </button>
      </div>
    </div>
  );
};
