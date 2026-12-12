import React, { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppDataProvider, useAppData } from '@/context/AppDataContext';
import { Layout } from '@/components/Layout';
import { HomePage } from '@/pages/HomePage';
import { LeaguePage } from '@/pages/LeaguePage';
import { LogScorePage } from '@/pages/LogScorePage';
import { FeedPage } from '@/pages/FeedPage';
import { ProfilePage } from '@/pages/ProfilePage';
import { AdminPage } from '@/pages/AdminPage';

const getInitialInviteCode = (): string => {
  if (typeof window === 'undefined') return '';
  return (new URLSearchParams(window.location.search).get('invite') ?? '').trim().toUpperCase();
};

const AuthGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    currentUser,
    isDemoMode,
    loading,
    signIn,
    signUp,
    checkClubInvite,
    authError,
    clearAuthError,
    needsPasswordSetup,
    completePasswordSetup,
  } = useAppData();
  const [initialInviteCode] = useState<string>(() => getInitialInviteCode());
  const [mode, setMode] = useState<'signin' | 'signup'>(() =>
    initialInviteCode ? 'signup' : 'signin',
  );
  const [inviteCode, setInviteCode] = useState<string>(initialInviteCode);
  const [inviteCheckError, setInviteCheckError] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordSetupError, setPasswordSetupError] = useState<string | null>(null);

  useEffect(() => {
    if (!initialInviteCode) return;
    let cancelled = false;
    checkClubInvite(initialInviteCode).then((res) => {
      if (cancelled) return;
      if (res.valid) {
        setInviteCheckError(null);
        setAuthNotice('Invite code verified! Create your bowler pass below.');
      } else {
        setAuthNotice(null);
        setInviteCheckError(
          res.reason || 'This invite code is invalid, revoked, or has already been used.',
        );
      }
    });
    return () => {
      cancelled = true;
    };
  }, [initialInviteCode, checkClubInvite]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FBF8F3] flex items-center justify-center text-base text-teal-700 font-display font-bold">
        Setting up the pins… 🎳
      </div>
    );
  }

  if (!isDemoMode && currentUser && needsPasswordSetup) {
    const displayedPasswordError = passwordSetupError || authError;
    return (
      <div className="min-h-screen bg-[#FBF8F3] flex items-center justify-center p-4">
        <div className="w-full max-w-md alley-card overflow-hidden">
          <div className="pin-stripe-bar" />
          <div className="p-6 space-y-5">
            <div className="flex items-center gap-3">
              <img
                src="/icon.svg"
                alt="High-Rollers"
                className="h-12 w-12 rounded-2xl border-2 border-[#E6DFD2]"
              />
              <div>
                <h1 className="font-display font-bold text-2xl text-[#1E2433]">
                  Welcome to High-Rollers! Set Your Password
                </h1>
                <p className="text-xs text-[#5A6478] font-medium">
                  Choose a password for your bowler pass so you can sign back in anytime.
                </p>
              </div>
            </div>

            {displayedPasswordError && (
              <div className="p-3 rounded-2xl bg-rose-50 border-2 border-rose-200 text-xs font-semibold text-rose-700">
                {displayedPasswordError}
              </div>
            )}

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setPasswordSetupError(null);
                clearAuthError();
                if (newPassword.length < 6) {
                  setPasswordSetupError('Password must be at least 6 characters.');
                  return;
                }
                if (newPassword !== confirmPassword) {
                  setPasswordSetupError('Passwords do not match.');
                  return;
                }
                setSubmitting(true);
                try {
                  await completePasswordSetup(newPassword);
                } catch {
                  // authError is already set in context
                } finally {
                  setSubmitting(false);
                }
              }}
              className="space-y-3"
            >
              <input
                type="password"
                required
                minLength={6}
                placeholder="New Password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-sm text-[#1E2433] focus:outline-none focus:bg-white focus:border-teal-500"
              />
              <input
                type="password"
                required
                minLength={6}
                placeholder="Confirm Password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-sm text-[#1E2433] focus:outline-none focus:bg-white focus:border-teal-500"
              />
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-2xl alley-btn-primary font-display font-bold text-sm cursor-pointer disabled:opacity-60"
              >
                {submitting ? 'Saving…' : 'Save Password & Enter Club'}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  if (!isDemoMode && !currentUser) {
    const displayedError = authError || inviteCheckError;
    return (
      <div className="min-h-screen bg-[#FBF8F3] flex items-center justify-center p-4">
        <div className="w-full max-w-md alley-card overflow-hidden">
          <div className="pin-stripe-bar" />
          <div className="p-6 space-y-5">
            <div className="flex items-center gap-3">
              <img
                src="/icon.svg"
                alt="High-Rollers"
                className="h-12 w-12 rounded-2xl border-2 border-[#E6DFD2]"
              />
              <div>
                <h1 className="font-display font-bold text-2xl text-[#1E2433]">
                  Welcome to the Lanes! 🎳
                </h1>
                <p className="text-xs text-[#5A6478] font-medium">
                  Invite-only bowling club. Sign in below or open your invite link to join.
                </p>
              </div>
            </div>

            {displayedError && (
              <div className="p-3 rounded-2xl bg-rose-50 border-2 border-rose-200 text-xs font-semibold text-rose-700">
                {displayedError}
              </div>
            )}

            {authNotice && (
              <div className="p-3 rounded-2xl bg-teal-50 border-2 border-teal-200 text-xs font-semibold text-teal-800">
                {authNotice}
              </div>
            )}

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setSubmitting(true);
                setAuthNotice(null);
                setInviteCheckError(null);
                try {
                  if (mode === 'signin') {
                    await signIn(email, password);
                  } else {
                    const res = await signUp(email, password, displayName, inviteCode);
                    if (typeof window !== 'undefined' && window.location.search.includes('invite=')) {
                      const url = new URL(window.location.href);
                      url.searchParams.delete('invite');
                      window.history.replaceState(null, '', url.pathname + url.search + url.hash);
                    }
                    if (res.needsEmailConfirmation) {
                      setAuthNotice(
                        'Account created! Check your inbox (and spam folder) for a confirmation link, then sign in below.',
                      );
                      setMode('signin');
                    }
                  }
                } catch {
                  // authError is already set in context
                } finally {
                  setSubmitting(false);
                }
              }}
              className="space-y-3"
            >
              {mode === 'signup' && (
                <>
                  <input
                    type="text"
                    required
                    placeholder="Invite Code (e.g. HR-XXXXXXXXXX)"
                    value={inviteCode}
                    onChange={(e) => {
                      setInviteCheckError(null);
                      setInviteCode(e.target.value.toUpperCase());
                    }}
                    className="w-full px-3.5 py-2.5 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-sm font-mono uppercase tracking-wider text-[#1E2433] focus:outline-none focus:bg-white focus:border-teal-500"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Your Bowler Name"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-sm text-[#1E2433] focus:outline-none focus:bg-white focus:border-teal-500"
                  />
                </>
              )}
              <input
                type="email"
                required
                placeholder="Email address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-sm text-[#1E2433] focus:outline-none focus:bg-white focus:border-teal-500"
              />
              <input
                type="password"
                required
                minLength={6}
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-sm text-[#1E2433] focus:outline-none focus:bg-white focus:border-teal-500"
              />
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-2xl alley-btn-primary font-display font-bold text-sm cursor-pointer disabled:opacity-60"
              >
                {submitting
                  ? 'Lacing up…'
                  : mode === 'signin'
                    ? 'Hit the Lanes'
                    : 'Join the Club'}
              </button>
            </form>

            <button
              type="button"
              onClick={() => {
                clearAuthError();
                setInviteCheckError(null);
                setAuthNotice(null);
                setMode(mode === 'signin' ? 'signup' : 'signin');
              }}
              className="w-full text-center text-xs font-bold text-teal-700 hover:underline cursor-pointer"
            >
              {mode === 'signin'
                ? 'Have an invite code? Join the club'
                : 'Already in the club? Sign in'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};

export const App: React.FC = () => {
  return (
    <AppDataProvider>
      <BrowserRouter>
        <AuthGate>
          <Layout>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/compete" element={<LeaguePage />} />
              <Route path="/league" element={<LeaguePage />} />
              <Route path="/log" element={<LogScorePage />} />
              <Route path="/feed" element={<FeedPage />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/profile/:userId" element={<ProfilePage />} />
              <Route path="/admin" element={<AdminPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Layout>
        </AuthGate>
      </BrowserRouter>
    </AppDataProvider>
  );
};

export default App;
