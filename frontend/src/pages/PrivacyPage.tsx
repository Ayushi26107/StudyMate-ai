import { Link } from 'react-router-dom';
import { ArrowLeft, Brain, Database, Lock, Moon, ShieldCheck, Sun, Trash2, UserCheck } from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext';

const SECTIONS = [
  {
    icon: Database,
    title: 'Data we collect',
    body: 'We collect only the minimum information required to run your private study workspace: your name, email address, preferred study language, academic level, study goals, and the documents, chats, notes, quizzes, and flashcards you choose to create. We also record basic sign-in timestamps and login counts for account security and aggregate statistics.',
  },
  {
    icon: Lock,
    title: 'How your credentials are protected',
    body: 'Passwords are never stored in plain text. Every password is protected using salted bcrypt hashing before being written to storage. API keys and administrative credentials stay strictly on the server and are never sent to the browser.',
  },
  {
    icon: UserCheck,
    title: 'Strict per-user data isolation',
    body: 'Every document, chat conversation, note, quiz attempt, and flashcard is tagged with your account identifier. Server-side authorization checks ensure only your authenticated session can read or modify your study materials. Even in the Admin Console, administrators see only account metadata and aggregate usage counts—never the contents of your private chats or uploaded documents.',
  },
  {
    icon: Trash2,
    title: 'Your right to erase your data',
    body: 'You may permanently delete your account at any time from your Profile page. Account deletion immediately removes your user profile, uploaded files, document chunks, chats, notes, quizzes, flashcards, and planner items from active storage.',
  },
];

export function PrivacyPage() {
  const { theme, toggleTheme } = useTheme();
  const isLight = theme === 'light';

  return (
    <div className="min-h-screen px-4 py-8">
      <div className="max-w-3xl mx-auto space-y-8 animate-fade-in">
        <header className="flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2 font-display font-bold tracking-tight">
            <div className="w-8 h-8 rounded-lg accent-icon-bg flex items-center justify-center text-white">
              <Brain className="w-4 h-4" />
            </div>
            <span className="text-[15px]">StudyMate AI</span>
          </Link>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className={`p-2 rounded-lg border transition-colors ${
                isLight ? 'border-slate-200 hover:bg-slate-100' : 'border-white/10 hover:bg-white/5'
              }`}
            >
              {isLight ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
            <Link
              to="/dashboard"
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium ${
                isLight ? 'border-slate-200 hover:bg-slate-100' : 'border-white/10 hover:bg-white/5'
              }`}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to app
            </Link>
          </div>
        </header>

        <section className="space-y-3">
          <span className="accent-badge inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold">
            <ShieldCheck className="w-3.5 h-3.5" />
            Privacy &amp; Data Transparency
          </span>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight">
            Your study data stays yours.
          </h1>
          <p className={`text-sm sm:text-base leading-relaxed ${isLight ? 'text-slate-600' : 'text-zinc-400'}`}>
            StudyMate AI follows data-minimization principles. We never sell student information, collect unnecessary personal details, or expose your private study materials to other users.
          </p>
        </section>

        <div className="grid gap-4">
          {SECTIONS.map(({ icon: Icon, title, body }) => (
            <article key={title} className="glass-card rounded-2xl p-6 flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl accent-surface flex items-center justify-center shrink-0" style={{ color: 'var(--accent-text)' }}>
                <Icon className="w-5 h-5" />
              </div>
              <div className="space-y-1.5">
                <h2 className="font-display text-base font-semibold">{title}</h2>
                <p className={`text-sm leading-relaxed ${isLight ? 'text-slate-600' : 'text-zinc-400'}`}>{body}</p>
              </div>
            </article>
          ))}
        </div>

        <footer className={`pt-4 border-t border-inherit flex flex-wrap items-center justify-between gap-4 text-xs ${isLight ? 'text-slate-500' : 'text-zinc-500'}`}>
          <span>Last updated: {new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</span>
          <div className="flex items-center gap-4">
            <Link to="/register" className="hover:underline">Create account</Link>
            <Link to="/login" className="hover:underline">Sign in</Link>
          </div>
        </footer>
      </div>
    </div>
  );
}
