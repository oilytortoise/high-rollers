import React, { useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppDataProvider, useAppData } from '@/context/AppDataContext';
import { Layout } from '@/components/Layout';
import { HomePage } from '@/pages/HomePage';
import { LeaguePage } from '@/pages/LeaguePage';
import { LogScorePage } from '@/pages/LogScorePage';
import { FeedPage } from '@/pages/FeedPage';
import { ProfilePage } from '@/pages/ProfilePage';
import { AdminPage } from '@/pages/AdminPage';

const AuthGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser, isDemoMode, loading, signIn, signUp, authError, clearAuthError } = useAppData();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FBF8F3] flex items-center justify-center text-base text-teal-700 font-display font-bold">
        Setting up the pins… 🎳
      </div>
    );
  }

  if (!isDemoMode && !currentUser) {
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
                  Sign in to check standings, book lanes, and track your games.
                </p>
              </div>
            </div>

            {authError && (
              <div className="p-3 rounded-2xl bg-rose-50 border-2 border-rose-200 text-xs font-semibold text-rose-700">
                {authError}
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
                try {
                  if (mode === 'signin') {
                    await signIn(email, password);
                  } else {
                    const res = await signUp(email, password, displayName);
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
                <input
                  type="text"
                  required
                  placeholder="Your Bowler Name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] text-sm text-[#1E2433] focus:outline-none focus:bg-white focus:border-teal-500"
                />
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
                setAuthNotice(null);
                setMode(mode === 'signin' ? 'signup' : 'signin');
              }}
              className="w-full text-center text-xs font-bold text-teal-700 hover:underline cursor-pointer"
            >
              {mode === 'signin'
                ? 'New to High-Rollers? Create your bowler pass'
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
