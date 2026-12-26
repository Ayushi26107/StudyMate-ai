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
  Settings,
  Sparkles,
  Sun,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/tutor', label: 'AI Tutor', icon: MessageSquare },
  { to: '/pdf-chat', label: 'Chat With PDF', icon: FileText },
  { to: '/documents', label: 'Document Library', icon: FolderOpen },
  { to: '/notes', label: 'AI Notes', icon: BookOpen },
  { to: '/quiz', label: 'Quiz Generator', icon: HelpCircle },
  { to: '/analytics', label: 'ML Analytics', icon: BarChart3 },
  { to: '/planner', label: 'Study Planner', icon: Calendar },
  { to: '/flashcards', label: 'Flashcards', icon: Layers },
  { to: '/reports', label: 'Study Reports', icon: Sparkles },
  { to: '/ai-tools', label: 'AI Learning Tools', icon: GitBranch },
  { to: '/study-hub', label: 'Study Hub', icon: Clock },
  { to: '/quiz/mistakes', label: 'Mistake Revision', icon: ListChecks },
  { to: '/workspace', label: 'Workspace', icon: FolderKanban },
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
    <div className={`min-h-screen flex ${isLight ? 'bg-slate-50 text-slate-900' : 'bg-zinc-950 text-zinc-100'}`}>
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 transform transition-transform duration-200 lg:static lg:translate-x-0 flex flex-col border-r ${
          isLight ? 'bg-white border-slate-200' : 'bg-zinc-900/90 border-white/10'
        } ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}
      >
        <div className="h-16 flex items-center justify-between px-5 border-b border-inherit">
          <Link to="/dashboard" className="flex items-center gap-2.5 font-semibold tracking-tight">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center text-white shadow-md shadow-indigo-500/20">
              <Brain className="w-4 h-4" />
            </div>
            <span className="text-base">StudyMate AI</span>
          </Link>
          <button
            className="lg:hidden p-1.5 rounded-lg opacity-70 hover:opacity-100"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-indigo-500/15 text-indigo-400 border border-indigo-500/25'
                    : isLight
                    ? 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-100'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="p-3 border-t border-inherit space-y-1">
          <NavLink
            to="/profile"
            onClick={() => setSidebarOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-indigo-500/15 text-indigo-400'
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
              `flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-indigo-500/15 text-indigo-400'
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
            className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium text-rose-400 hover:bg-rose-500/10 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header
          className={`h-16 flex items-center justify-between px-4 sm:px-6 border-b sticky top-0 z-30 backdrop-blur-md ${
            isLight ? 'bg-white/80 border-slate-200' : 'bg-zinc-950/80 border-white/10'
          }`}
        >
          <div className="flex items-center gap-3">
            <button
              className="lg:hidden p-2 rounded-lg border border-white/10"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="hidden sm:block text-sm opacity-75">
              Welcome back, <span className="font-semibold opacity-100">{user?.full_name}</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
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
              className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-xs font-medium text-indigo-400"
            >
              <span>{user?.preferred_language || 'English'}</span>
              <span>•</span>
              <span>{user?.difficulty_level || 'Intermediate'}</span>
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
