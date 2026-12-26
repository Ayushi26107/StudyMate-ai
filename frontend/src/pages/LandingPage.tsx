import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Brain,
  Calendar,
  FileText,
  HelpCircle,
  Layers,
  MessageSquare,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

const FEATURES = [
  {
    icon: MessageSquare,
    title: 'Intelligent AI Tutor',
    desc: '5 tailored study modes in English, Hindi, and Gujarati with step-by-step explanations and code walkthroughs.',
  },
  {
    icon: FileText,
    title: 'Chat With PDF (RAG)',
    desc: 'Upload PDF, DOCX, or TXT notes. Get grounded answers with exact document & page citations.',
  },
  {
    icon: BookOpen,
    title: 'AI Notes Generator',
    desc: 'Create short notes, chapter summaries, formula sheets, and exam-ready answers—editable & downloadable.',
  },
  {
    icon: HelpCircle,
    title: 'Adaptive Quiz Engine',
    desc: 'MCQs, True/False, Fill-in-the-Blanks, and Conceptual questions with timer, instant grading & explanations.',
  },
  {
    icon: BarChart3,
    title: 'ML Learning Analytics',
    desc: 'Scikit-learn powered topic weakness detection, performance trends, and next-quiz score predictions.',
  },
  {
    icon: Calendar,
    title: 'Smart Study Planner & Flashcards',
    desc: 'Deadline-aware study schedules, SM-2 spaced repetition flashcards, and downloadable PDF reports.',
  },
];

export function LandingPage() {
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col">
      {/* Navbar */}
      <header className="border-b border-white/10 backdrop-blur-md bg-zinc-950/80 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5 font-semibold text-lg tracking-tight">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center text-white">
              <Brain className="w-4 h-4" />
            </div>
            <span>StudyMate AI</span>
          </div>
          <div className="flex items-center gap-3">
            {user ? (
              <Link
                to="/dashboard"
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-sm font-medium text-white transition-colors flex items-center gap-2"
              >
                Open Dashboard <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="px-4 py-2 rounded-xl text-sm font-medium text-zinc-300 hover:text-white transition-colors"
                >
                  Log in
                </Link>
                <Link
                  to="/register"
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-sm font-medium text-white transition-colors"
                >
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden py-20 sm:py-28 px-4 sm:px-6">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(99,102,241,0.16),transparent_60%)] pointer-events-none" />
        <div className="max-w-4xl mx-auto text-center relative z-10">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-indigo-500/10 border border-indigo-500/25 text-indigo-300 text-xs font-medium mb-6"
          >
            <Sparkles className="w-3.5 h-3.5" />
            RAG + Scikit-learn ML + Spaced Repetition
          </motion.div>
          <motion.h1
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.05 }}
            className="text-4xl sm:text-6xl font-bold tracking-tight text-white leading-tight"
          >
            Your Personal AI Study Copilot, Grounded in{' '}
            <span className="bg-gradient-to-r from-indigo-400 via-violet-400 to-emerald-400 bg-clip-text text-transparent">
              Your Own Notes
            </span>
          </motion.h1>
          <p className="mt-6 text-lg text-zinc-400 max-w-2xl mx-auto leading-relaxed">
            Upload lecture PDFs, ask cited questions, generate exam-focused notes and adaptive quizzes,
            and track weak topics with real machine-learning analytics.
          </p>
          <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
            <Link
              to={user ? '/dashboard' : '/register'}
              className="px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-medium text-sm transition-all shadow-lg shadow-indigo-600/25 flex items-center gap-2"
            >
              Start Studying Free <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/login"
              className="px-6 py-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-200 font-medium text-sm transition-all"
            >
              Sign In to Workspace
            </Link>
          </div>
        </div>
      </section>

      {/* Feature Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pb-24 w-full">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {FEATURES.map((f, idx) => (
            <motion.div
              key={f.title}
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.35, delay: idx * 0.04 }}
              className="rounded-2xl border border-white/10 bg-zinc-900/50 p-6 hover:border-indigo-500/30 transition-colors"
            >
              <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/20 flex items-center justify-center text-indigo-400 mb-4">
                <f.icon className="w-5 h-5" />
              </div>
              <h3 className="font-semibold text-base text-white mb-2">{f.title}</h3>
              <p className="text-sm text-zinc-400 leading-relaxed">{f.desc}</p>
            </motion.div>
          ))}
        </div>
      </section>

      <footer className="mt-auto border-t border-white/10 py-6 px-4 text-center text-xs text-zinc-500 flex items-center justify-center gap-2">
        <ShieldCheck className="w-4 h-4 text-emerald-500" />
        <span>StudyMate AI — Built with FastAPI, React, TypeScript, RAG & Scikit-learn</span>
      </footer>
    </div>
  );
}
