import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  BookOpen,
  Brain,
  Calendar,
  Clock,
  Columns2,
  FileText,
  FolderKanban,
  FolderOpen,
  GitBranch,
  HelpCircle,
  Layers,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  Sparkles,
  Sun,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { ACCENT_OPTIONS, useTheme } from '../contexts/ThemeContext';
import { CommandPalette } from '../components/CommandPalette';

const NAV_GROUPS = [
  {
    title: 'Overview',
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { to: '/analytics', label: 'ML Analytics', icon: BarChart3 },
      { to: '/reports', label: 'Study Reports', icon: Sparkles },
    ],
  },
  {
    title: 'AI & Documents',
    items: [
      { to: '/studio', label: 'Study Studio', icon: Columns2 },
      { to: '/tutor', label: 'AI Tutor', icon: MessageSquare },
      { to: '/pdf-chat', label: 'Chat With PDF', icon: FileText },
      { to: '/ai-tools', label: 'AI Learning Tools', icon: GitBranch },
      { to: '/notes', label: 'AI Notes', icon: BookOpen },
      { to: '/documents', label: 'Document Library', icon: FolderOpen },
    ],
  },
  {
    title: 'Practice & Planning',
    items: [
      { to: '/quiz', label: 'Quiz Generator', icon: HelpCircle },
      { to: '/quiz/mistakes', label: 'Mistake Revision', icon: ListChecks },
      { to: '/flashcards', label: 'Flashcards', icon: Layers },
      { to: '/planner', label: 'Study Planner', icon: Calendar },
      { to: '/study-hub', label: 'Study Hub', icon: Clock },
    ],
  },
  {
    title: 'Workspace',
    items: [{ to: '/workspace', label: 'Bookmarks & History', icon: FolderKanban }],
  },
];

const ROUTE_TITLES: Record<string, string> = {
  '/dashboard': 'Dashboard',
  '/studio': 'Study Studio',
  '/tutor': 'AI Tutor',
  '/pdf-chat': 'Chat With PDF',
  '/ai-tools': 'AI Learning Tools',
  '/notes': 'AI Notes',
  '/documents': 'Document Library',
  '/quiz': 'Quiz Generator',
  '/quiz/mistakes': 'Mistake Revision',
  '/flashcards': 'Flashcards',
  '/planner': 'Study Planner',
  '/study-hub': 'Study Hub',
  '/analytics': 'ML Analytics',
  '/reports': 'Study Reports',
  '/workspace': 'Bookmarks & History',
  '/profile': 'Profile',
  '/settings': 'Settings',
  '/admin': 'Admin Console',
};

export function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme, accent, setAccent } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showColorMenu, setShowColorMenu] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    return localStorage.getItem('studymate_sidebar_collapsed') === 'true';
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const isStudioRoute = location.pathname.startsWith('/studio');
  const isLight = theme === 'light';
  const currentTitle =
    ROUTE_TITLES[location.pathname] ||
    (location.pathname.startsWith('/quiz/attempt')
      ? 'Quiz Attempt'
      : location.pathname.startsWith('/quiz/results')
        ? 'Quiz Results'
        : 'StudyMate AI');

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem('studymate_sidebar_collapsed', String(next));
      return next;
    });
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className={`min-h-screen flex ${isLight ? 'text-slate-900' : 'text-zinc-100'}`}>
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />

      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Collapsible Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 transform transition-all duration-200 lg:static lg:translate-x-0 flex flex-col border-r backdrop-blur-xl ${
          collapsed ? 'lg:w-[72px]' : 'lg:w-64'
        } w-64 ${
          isLight ? 'bg-white/95 border-slate-200' : 'bg-[#0b0d14]/95 border-white/8'
        } ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}
      >
        <div
          className={`h-16 flex items-center border-b border-inherit ${
            collapsed ? 'lg:justify-center px-3' : 'justify-between px-4'
          }`}
        >
          <Link to="/dashboard" className="flex items-center gap-2.5 font-display font-bold tracking-tight min-w-0">
            <div className="w-8 h-8 rounded-lg accent-icon-bg flex items-center justify-center text-white shrink-0">
              <Brain className="w-4 h-4" />
            </div>
            {!collapsed && (
              <span className="text-[15px] whitespace-nowrap shrink-0">
                StudyMate AI
              </span>
            )}
          </Link>
          <button
            className="lg:hidden p-1.5 rounded-lg opacity-70 hover:opacity-100"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" />
          </button>
          {!collapsed && (
            <button
              type="button"
              onClick={toggleCollapsed}
              title="Collapse sidebar"
              aria-label="Collapse sidebar"
              className={`hidden lg:inline-flex p-1.5 rounded-lg transition-colors ${
                isLight ? 'text-slate-500 hover:bg-slate-100' : 'text-zinc-400 hover:bg-white/10 hover:text-zinc-100'
              }`}
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          )}
        </div>

        {collapsed && (
          <div className="hidden lg:flex justify-center pt-2">
            <button
              type="button"
              onClick={toggleCollapsed}
              title="Expand sidebar"
              aria-label="Expand sidebar"
              className={`p-1.5 rounded-lg transition-colors ${
                isLight ? 'text-slate-500 hover:bg-slate-100' : 'text-zinc-400 hover:bg-white/10 hover:text-zinc-100'
              }`}
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          </div>
        )}

        <nav className="flex-1 overflow-y-auto px-2.5 py-4 space-y-5">
          {NAV_GROUPS.map((group) => (
            <div key={group.title} className="space-y-0.5">
              {!collapsed && (
                <p
                  className={`px-3 pb-1 text-[11px] font-medium ${
                    isLight ? 'text-slate-400' : 'text-zinc-500'
                  }`}
                >
                  {group.title}
                </p>
              )}
              {group.items.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  title={collapsed ? label : undefined}
                  onClick={() => setSidebarOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap ${
                      collapsed ? 'lg:justify-center lg:px-2 px-3 py-2 gap-3' : 'gap-2.5 px-3 py-2'
                    } ${
                      isActive
                        ? 'accent-active'
                        : isLight
                          ? 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 border border-transparent'
                          : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-100 border border-transparent'
                    }`
                  }
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className={collapsed ? 'lg:hidden truncate' : 'truncate'}>{label}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="p-2.5 border-t border-inherit space-y-0.5">
          <NavLink
            to="/profile"
            title={collapsed ? 'Profile' : undefined}
            onClick={() => setSidebarOpen(false)}
            className={({ isActive }) =>
              `flex items-center rounded-lg text-[13px] font-medium transition-colors ${
                collapsed ? 'lg:justify-center lg:px-2 px-3 py-2 gap-3' : 'gap-2.5 px-3 py-2'
              } ${
                isActive
                  ? 'accent-active'
                  : isLight
                    ? 'text-slate-600 hover:bg-slate-100'
                    : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-100'
              }`
            }
          >
            <UserIcon className="w-4 h-4 shrink-0" />
            <span className={collapsed ? 'lg:hidden' : ''}>Profile</span>
          </NavLink>
          {user?.role === 'admin' && (
            <NavLink
              to="/admin"
              title={collapsed ? 'Admin Console' : undefined}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center rounded-lg text-[13px] font-medium transition-colors ${
                  collapsed ? 'lg:justify-center lg:px-2 px-3 py-2 gap-3' : 'gap-2.5 px-3 py-2'
                } ${
                  isActive
                    ? 'accent-active'
                    : isLight
                      ? 'text-slate-600 hover:bg-slate-100'
                      : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-100'
                }`
              }
            >
              <Shield className="w-4 h-4 shrink-0" />
              <span className={collapsed ? 'lg:hidden' : ''}>Admin Console</span>
            </NavLink>
          )}
          <NavLink
            to="/privacy"
            title={collapsed ? 'Privacy' : undefined}
            onClick={() => setSidebarOpen(false)}
            className={({ isActive }) =>
              `flex items-center rounded-lg text-[13px] font-medium transition-colors ${
                collapsed ? 'lg:justify-center lg:px-2 px-3 py-2 gap-3' : 'gap-2.5 px-3 py-2'
              } ${
                isActive
                  ? 'accent-active'
                  : isLight
                    ? 'text-slate-600 hover:bg-slate-100'
                    : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-100'
              }`
            }
          >
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span className={collapsed ? 'lg:hidden' : ''}>Privacy</span>
          </NavLink>
          <NavLink
            to="/settings"
            title={collapsed ? 'Settings' : undefined}
            onClick={() => setSidebarOpen(false)}
            className={({ isActive }) =>
              `flex items-center rounded-lg text-[13px] font-medium transition-colors ${
                collapsed ? 'lg:justify-center lg:px-2 px-3 py-2 gap-3' : 'gap-2.5 px-3 py-2'
              } ${
                isActive
                  ? 'accent-active'
                  : isLight
                    ? 'text-slate-600 hover:bg-slate-100'
                    : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-100'
              }`
            }
          >
            <Settings className="w-4 h-4 shrink-0" />
            <span className={collapsed ? 'lg:hidden' : ''}>Settings</span>
          </NavLink>
          <button
            onClick={handleLogout}
            title={collapsed ? 'Log out' : undefined}
            className={`w-full flex items-center rounded-lg text-[13px] font-medium text-rose-500 hover:bg-rose-500/10 transition-colors ${
              collapsed ? 'lg:justify-center lg:px-2 px-3 py-2 gap-3' : 'gap-2.5 px-3 py-2'
            }`}
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span className={collapsed ? 'lg:hidden' : ''}>Log out</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header
          className={`h-16 flex items-center justify-between gap-4 px-4 sm:px-6 border-b sticky top-0 z-30 backdrop-blur-xl ${
            isLight ? 'bg-white/88 border-slate-200' : 'bg-[#090a10]/84 border-white/8'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              className={`lg:hidden p-2 rounded-lg border shrink-0 ${
                isLight ? 'border-slate-200' : 'border-white/10'
              }`}
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="hidden sm:flex items-center gap-2 text-sm min-w-0">
              <span className="opacity-50 whitespace-nowrap shrink-0">StudyMate</span>
              <span className="opacity-35" aria-hidden="true">/</span>
              <span className="font-semibold truncate">{currentTitle}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs transition-colors whitespace-nowrap shrink-0 ${
                isLight
                  ? 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                  : 'border-white/10 bg-white/[0.04] text-zinc-400 hover:bg-white/10 hover:text-zinc-200'
              }`}
              aria-label="Open command palette"
            >
              <Search className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Search</span>
              <kbd className={`hidden md:inline font-mono text-[10px] px-1.5 py-0.5 rounded ${isLight ? 'bg-white border border-slate-200' : 'bg-white/8 text-zinc-300'}`}>
                ⌘K
              </kbd>
            </button>

            {/* Accent Color Theme Switcher */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowColorMenu((v) => !v)}
                className={`p-2 rounded-lg border transition-colors ${
                  isLight ? 'border-slate-200 hover:bg-slate-100' : 'border-white/10 hover:bg-white/5'
                }`}
                title="Accent color"
                aria-label="Change color theme"
              >
                <Palette className="w-4 h-4" />
              </button>
              {showColorMenu && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setShowColorMenu(false)} />
                  <div
                    className={`absolute right-0 mt-2 z-50 w-48 rounded-xl border p-3 shadow-xl space-y-2 ${
                      isLight ? 'bg-white border-slate-200' : 'bg-[#12141f] border-white/15'
                    }`}
                  >
                    <p className="text-[11px] font-medium opacity-60 px-1">
                      Accent color
                    </p>
                    <div className="flex items-center justify-between gap-1.5 px-1">
                      {ACCENT_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setAccent(opt.id);
                            setShowColorMenu(false);
                          }}
                          title={opt.label}
                          aria-label={`${opt.label} theme`}
                          className={`w-7 h-7 rounded-full transition-transform hover:scale-110 ${
                            accent === opt.id ? 'ring-2 ring-offset-2 ring-current scale-105' : ''
                          }`}
                          style={{ background: opt.swatch }}
                        />
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>

            <button
              onClick={toggleTheme}
              className={`p-2 rounded-lg border transition-colors ${
                isLight ? 'border-slate-200 hover:bg-slate-100' : 'border-white/10 hover:bg-white/5'
              }`}
              title={`Switch to ${isLight ? 'dark' : 'light'} mode`}
              aria-label="Toggle theme"
            >
              {isLight ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>

            <Link
              to="/profile"
              className={`hidden md:flex items-center gap-1.5 pl-2 text-xs transition-opacity hover:opacity-100 whitespace-nowrap shrink-0 ${
                isLight ? 'text-slate-600' : 'text-zinc-400'
              }`}
            >
              <span className="font-medium" style={{ color: isLight ? '#0f172a' : '#f4f4f6' }}>
                {user?.full_name?.split(' ')[0] || 'Scholar'}
              </span>
              <span aria-hidden="true">·</span>
              <span>{user?.preferred_language || 'English'}</span>
            </Link>
          </div>
        </header>

        <main
          className={`flex-1 w-full mx-auto animate-fade-in ${
            isStudioRoute ? 'p-3 sm:p-4 lg:p-5 max-w-[1600px]' : 'p-4 sm:p-6 lg:p-8 max-w-7xl'
          }`}
        >
          {children}
        </main>
      </div>
    </div>
  );
}

