import React, { useEffect, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  AtSign,
  Bell,
  Camera,
  CheckCheck,
  Home,
  Newspaper,
  Shield,
  Trophy,
  User,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { Avatar } from './Avatar';

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    state,
    currentUser,
    isDemoMode,
    switchDemoUser,
    markNotificationRead,
    markAllNotificationsRead,
  } = useAppData();
  const navigate = useNavigate();

  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [notifOpen, setNotifOpen] = useState(false);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const activeSeason =
    state.seasons.find((s) => s.status === 'active') ?? state.seasons[0] ?? null;

  const activeCompetitionsCount = state.seasons.filter((s) => s.status === 'active').length;

  const myNotifications = state.notifications
    .filter((n) => n.user_id === currentUser?.id)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  const unreadCount = myNotifications.filter((n) => !n.read).length;

  const navItems = [
    { to: '/', label: 'Home', mobileLabel: 'Home', icon: Home },
    { to: '/compete', label: 'Compete', mobileLabel: 'Compete', icon: Trophy },
    { to: '/log', label: 'Log Score', mobileLabel: 'Score', icon: Camera, highlight: true },
    { to: '/feed', label: 'Alley Feed', mobileLabel: 'Feed', icon: Newspaper },
    { to: '/profile', label: 'My Locker', mobileLabel: 'Locker', icon: User },
  ];

  const isAdmin = currentUser?.role === 'admin';

  return (
    <div className="min-h-screen bg-[#FBF8F3] text-[#1E2433] flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 bg-white border-r-2 border-[#E6DFD2] z-30">
        <div className="p-5 border-b-2 border-[#E6DFD2] flex items-center gap-3">
          <img
            src="/icon.svg"
            alt="High-Rollers"
            className="h-11 w-11 shrink-0"
          />
          <div>
            <div className="font-display font-bold text-lg tracking-tight text-[#1E2433] leading-tight">
              High-Rollers
            </div>
            <div className="text-[11px] text-teal-700 font-bold">Social Bowling Club 🎳</div>
          </div>
        </div>

        {activeSeason && (
          <div className="mx-4 mt-4 p-3.5 rounded-2xl bg-gradient-to-br from-[#133C47] to-[#154A54] text-white border-2 border-[#0B2B33] shadow-[0_2px_0_#C8DFDC]">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[10px] uppercase tracking-wider text-teal-200 font-bold">
                Active Comp
              </div>
              <span className="px-1.5 py-0.5 rounded-full bg-teal-400/20 text-teal-200 text-[10px] font-bold">
                {activeCompetitionsCount} Live
              </span>
            </div>
            <div className="text-sm font-display font-bold text-white mt-0.5 truncate">
              {activeSeason.name}
            </div>
            <div className="text-[11px] text-teal-200 mt-1 font-medium">
              Round {activeSeason.current_round} of {activeSeason.total_rounds} •{' '}
              <span className="capitalize">{activeSeason.format}</span>
            </div>
          </div>
        )}

        <nav className="flex-1 px-3 py-4 space-y-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-semibold transition ${
                    item.highlight
                      ? 'alley-btn-primary my-2.5 font-bold'
                      : isActive
                        ? 'bg-teal-50 text-teal-800 border-2 border-teal-200'
                        : 'text-[#5A6478] hover:bg-[#FAF6EE] hover:text-[#1E2433] border-2 border-transparent'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}

          {isAdmin && (
            <NavLink
              to="/admin"
              className={({ isActive }) =>
                `flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-semibold transition mt-2 ${
                  isActive
                    ? 'bg-rose-50 text-rose-700 border-2 border-rose-200'
                    : 'text-[#5A6478] hover:bg-rose-50/50 hover:text-rose-700 border-2 border-transparent'
                }`
              }
            >
              <Shield className="h-4 w-4 shrink-0 text-rose-500" />
              <span>Commish Desk</span>
            </NavLink>
          )}
        </nav>

        {currentUser && (
          <div className="p-4 border-t-2 border-[#E6DFD2] bg-[#FAF6EE]/70">
            <div className="flex items-center gap-2.5">
              <Avatar profile={currentUser} />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold text-[#1E2433] truncate">
                  {currentUser.display_name}
                </div>
                <div className="text-[11px] text-[#5A6478] truncate capitalize font-medium">
                  {currentUser.role === 'admin' ? 'Commissioner' : 'Club Bowler'} •{' '}
                  {currentUser.home_alley || 'Metro Lanes'}
                </div>
              </div>
            </div>
          </div>
        )}
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 md:pl-64 flex flex-col min-h-screen">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 bg-[#FBF8F3]/90 backdrop-blur-md border-b-2 border-[#E6DFD2]">
          {!isOnline && (
            <div className="bg-teal-100 border-b border-teal-300 px-4 py-1.5 text-xs text-teal-900 font-semibold flex items-center justify-center gap-2">
              <WifiOff className="h-3.5 w-3.5" />
              <span>Offline mode — cached data active. Your scores save locally until back online!</span>
            </div>
          )}

          <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 md:hidden">
              <img
                src="/icon.svg"
                alt="High-Rollers"
                className="h-8 w-8 shrink-0"
              />
              <div>
                <div className="font-display font-bold text-sm leading-tight text-[#1E2433]">
                  High-Rollers
                </div>
                {activeSeason && (
                  <div className="text-[10px] text-teal-700 font-bold leading-tight">
                    Rd {activeSeason.current_round}/{activeSeason.total_rounds} •{' '}
                    {activeSeason.name}
                  </div>
                )}
              </div>
            </div>

            <div className="hidden md:flex items-center gap-2 text-xs text-[#5A6478]">
              <span className="font-bold text-[#1E2433]">{state.league.name}</span>
              <span>•</span>
              <span className="font-medium">{state.league.home_alley || 'Metro Lanes'}</span>
            </div>

            <div className="flex items-center gap-2">
              {isDemoMode && (
                <div className="flex items-center gap-1.5 bg-white border-2 border-teal-200 rounded-full px-2.5 py-1 shadow-xs">
                  <Users className="h-3.5 w-3.5 text-teal-600 shrink-0" />
                  <select
                    aria-label="Switch Demo Account"
                    value={currentUser?.id || ''}
                    onChange={(e) => switchDemoUser(e.target.value)}
                    className="bg-transparent text-xs font-bold text-[#1E2433] focus:outline-none cursor-pointer pr-1"
                  >
                    {state.profiles.map((p) => (
                      <option key={p.id} value={p.id} className="bg-white text-[#1E2433]">
                        {p.display_name} ({p.role === 'admin' ? 'Commish' : 'Player'})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {isAdmin && (
                <NavLink
                  to="/admin"
                  className="md:hidden inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-rose-50 border-2 border-rose-200 text-rose-700 text-xs font-bold"
                >
                  <Shield className="h-3.5 w-3.5" />
                  <span>Commish</span>
                </NavLink>
              )}

              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                aria-label="Notifications"
                className="relative p-2 rounded-full bg-white border-2 border-[#E6DFD2] hover:border-teal-400 text-[#1E2433] transition cursor-pointer shadow-xs"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 h-4 min-w-4 px-1 rounded-full bg-rose-500 text-[10px] font-bold text-white flex items-center justify-center ring-2 ring-[#FBF8F3]">
                    {unreadCount}
                  </span>
                )}
              </button>
            </div>
          </div>
        </header>

        {/* Notifications Drawer */}
        {notifOpen && (
          <div className="fixed inset-0 z-40 flex justify-end bg-[#1E2433]/40 backdrop-blur-xs">
            <div
              className="fixed inset-0"
              onClick={() => setNotifOpen(false)}
              aria-hidden="true"
            />
            <div className="relative w-full max-w-sm bg-white border-l-2 border-[#E6DFD2] h-full flex flex-col shadow-2xl">
              <div className="p-4 border-b-2 border-[#E6DFD2] flex items-center justify-between">
                <div>
                  <h2 className="font-display font-bold text-base text-[#1E2433]">
                    Club Alerts 🔔
                  </h2>
                  <p className="text-xs text-[#5A6478]">
                    {unreadCount > 0 ? `${unreadCount} fresh updates` : 'All caught up!'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {typeof window !== 'undefined' &&
                    'Notification' in window &&
                    Notification.permission === 'default' && (
                      <button
                        type="button"
                        onClick={() => Notification.requestPermission()}
                        className="text-[11px] font-bold px-2 py-1 rounded-lg bg-teal-50 border border-teal-200 text-teal-800 hover:bg-teal-100 cursor-pointer"
                      >
                        Enable Push
                      </button>
                    )}
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={() => markAllNotificationsRead()}
                      className="text-xs font-bold text-teal-700 hover:text-teal-600 flex items-center gap-1 cursor-pointer"
                    >
                      <CheckCheck className="h-3.5 w-3.5" />
                      Read all
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setNotifOpen(false)}
                    className="p-1.5 rounded-xl hover:bg-[#FAF6EE] text-[#5A6478] cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-[#EFE7DA]">
                {myNotifications.length === 0 ? (
                  <div className="p-8 text-center text-sm text-[#5A6478]">
                    No alerts yet! Matchups, challenges, and alley nights will pop up here.
                  </div>
                ) : (
                  myNotifications.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => {
                        markNotificationRead(n.id);
                        setNotifOpen(false);
                        if (n.link_to) navigate(n.link_to);
                      }}
                      className={`w-full text-left p-4 hover:bg-[#FAF6EE] transition cursor-pointer ${
                        !n.read ? 'bg-teal-50/70' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-sm font-bold text-[#1E2433] flex items-center gap-1.5">
                          {n.type === 'mention' && (
                            <span className="inline-flex items-center justify-center h-4 w-4 rounded-full bg-teal-100 text-teal-700 shrink-0">
                              <AtSign className="h-2.5 w-2.5" />
                            </span>
                          )}
                          <span>{n.title}</span>
                        </span>
                        {!n.read && (
                          <span className="h-2.5 w-2.5 rounded-full bg-teal-500 mt-1.5 shrink-0" />
                        )}
                      </div>
                      <p className="text-xs text-[#5A6478] mt-1">{n.body}</p>
                      <span className="text-[10px] text-[#7D8799] mt-1.5 block font-medium">
                        {new Date(n.created_at).toLocaleString([], {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* Page Container */}
        <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-5 pb-28 md:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t-2 border-[#E6DFD2] pb-safe shadow-lg">
        <div className="grid grid-cols-5 items-center h-16 px-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            if (item.highlight) {
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className="flex flex-col items-center justify-center -mt-5"
                >
                  <span className="h-12 w-12 rounded-2xl bg-teal-500 text-white shadow-[0_3px_0_#0F766E] flex items-center justify-center border-4 border-[#FBF8F3]">
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="text-[10px] font-bold text-teal-700 mt-0.5">
                    {item.mobileLabel}
                  </span>
                </NavLink>
              );
            }
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-bold ${
                    isActive ? 'text-teal-700' : 'text-[#7D8799]'
                  }`
                }
              >
                <Icon className="h-5 w-5" />
                <span>{item.mobileLabel}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
