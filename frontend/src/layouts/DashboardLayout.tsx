import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  BookOpen,
  Brain,
  Calendar,
  Clock,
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
  Search,
  Settings,
  Sparkles,
  Sun,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';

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

export function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const isLight = theme === 'light';

  return (
    <div className={`min-h-screen flex ${isLight ? 'text-slate-900' : 'text-zinc-100'}`}>
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 transform transition-transform duration-200 lg:static lg:translate-x-0 flex flex-col border-r backdrop-blur-xl ${
          isLight ? 'bg-white/90 border-slate-200' : 'bg-[#0b0b13]/95 border-white/8'
        } ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}
      >
        <div className="h-16 flex items-center justify-between px-5 border-b border-inherit">
          <Link to="/dashboard" className="flex items-center gap-2.5 font-bold tracking-tight">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 flex items-center justify-center text-white shadow-lg shadow-indigo-500/30">
              <Brain className="w-4 h-4" />
            </div>
            <span className="text-base">
              StudyMate <span className="gradient-text">AI</span>
            </span>
          </Link>
          <button
            className="lg:hidden p-1.5 rounded-lg opacity-70 hover:opacity-100"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {NAV_GROUPS.map((group) => (
            <div key={group.title} className="space-y-1">
              <p
                className={`px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider ${
                  isLight ? 'text-slate-400' : 'text-zinc-500'
                }`}
              >
                {group.title}
              </p>
              {group.items.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  onClick={() => setSidebarOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2 rounded-xl text-[13px] font-medium transition-all ${
                      isActive
                        ? 'bg-gradient-to-r from-indigo-500/20 to-violet-500/10 text-indigo-300 border border-indigo-500/30 shadow-sm shadow-indigo-500/10'
                        : isLight
                        ? 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 border border-transparent'
                        : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-100 border border-transparent'
                    }`
                  }
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{label}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="p-3 border-t border-inherit space-y-1">
          <NavLink
            to="/profile"
            onClick={() => setSidebarOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2 rounded-xl text-[13px] font-medium transition-colors ${
                isActive
                  ? 'bg-indigo-500/15 text-indigo-300'
                  : isLight
                  ? 'text-slate-600 hover:bg-slate-100'
                  : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-100'
              }`
            }
          >
            <UserIcon className="w-4 h-4" />
            <span>Profile</span>
          </NavLink>
          <NavLink
            to="/settings"
            onClick={() => setSidebarOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2 rounded-xl text-[13px] font-medium transition-colors ${
                isActive
                  ? 'bg-indigo-500/15 text-indigo-300'
                  : isLight
                  ? 'text-slate-600 hover:bg-slate-100'
                  : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-100'
              }`
            }
          >
            <Settings className="w-4 h-4" />
            <span>Settings</span>
          </NavLink>
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-[13px] font-medium text-rose-400 hover:bg-rose-500/10 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header
          className={`h-16 flex items-center justify-between px-4 sm:px-6 border-b sticky top-0 z-30 backdrop-blur-xl ${
            isLight ? 'bg-white/80 border-slate-200' : 'bg-[#07070c]/80 border-white/8'
          }`}
        >
          <div className="flex items-center gap-3">
            <button
              className="lg:hidden p-2 rounded-xl border border-white/10"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="hidden sm:flex items-center gap-2 text-sm">
              <span className="opacity-60">Welcome back,</span>
              <span className="font-semibold">{user?.full_name}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              to="/workspace"
              className={`hidden md:flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs transition-colors ${
                isLight
                  ? 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                  : 'border-white/10 bg-white/5 text-zinc-400 hover:bg-white/10 hover:text-zinc-200'
              }`}
            >
              <Search className="w-3.5 h-3.5" />
              <span>Search materials...</span>
            </Link>
            <button
              onClick={toggleTheme}
              className={`p-2 rounded-xl border transition-colors ${
                isLight ? 'border-slate-200 hover:bg-slate-100' : 'border-white/10 hover:bg-white/5'
              }`}
              title={`Switch to ${isLight ? 'dark' : 'light'} mode`}
              aria-label="Toggle theme"
            >
              {isLight ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
            <Link
              to="/profile"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-500/10 border border-indigo-500/25 text-xs font-medium text-indigo-300 hover:bg-indigo-500/15 transition-colors"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span className="hidden sm:inline">{user?.education_level || 'Undergraduate'}</span>
              <span className="hidden sm:inline opacity-50">•</span>
              <span>{user?.preferred_language || 'English'}</span>
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto animate-fade-in">
          {children}
        </main>
      </div>
    </div>
  );
}
