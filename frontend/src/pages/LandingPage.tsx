import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Code2,
  Columns2,
  FileDown,
  Globe,
  Languages,
  Moon,
  Send,
  Sun,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { ACCENT_OPTIONS, useTheme } from '../contexts/ThemeContext';

const QUICK_PROMPTS = [
  'Explain Fourier Transform with a simple analogy',
  'Compare SQL vs NoSQL in a clean table',
  'Debug a binary search edge case in Python',
  'ગુજરાતીમાં ન્યુટનના નિયમો સમજાવો',
];

const CAPABILITY_INDEX = [
  {
    num: '01',
    icon: Globe,
    title: 'Web Research & Citations',
    desc: 'Switch on live Google Search grounding inside AI Tutor to pair reasoning with clickable source links.',
  },
  {
    num: '02',
    icon: Code2,
    title: 'Coding & Step-by-Step Math',
    desc: 'Generate, trace, and debug code across languages alongside KaTeX derivations and exam-trap warnings.',
  },
  {
    num: '03',
    icon: Languages,
    title: 'English, Hindi & Gujarati',
    desc: 'Study naturally in English, हिन्दी, or ગુજરાતી across tutoring, notes, quizzes, and active-recall decks.',
  },
  {
    num: '04',
    icon: FileDown,
    title: 'PDF, DOCX, Markdown & TXT',
    desc: 'Export structured study guides, comparison tables, and question banks as clean downloadable files.',
  },
];

function SafePhoto({
  src,
  alt,
  className = '',
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div
        className={`flex items-center justify-center bg-gradient-to-br from-slate-800 via-slate-900 to-zinc-950 text-zinc-400 ${className}`}
      >
        <Columns2 className="w-10 h-10 opacity-40" />
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function LandingPage() {
  const { user } = useAuth();
  const { theme, toggleTheme, accent, setAccent } = useTheme();
  const navigate = useNavigate();
  const [heroPrompt, setHeroPrompt] = useState('');
  const isLight = theme === 'light';

  const handleLaunchChat = (promptText: string) => {
    const clean = promptText.trim();
    if (clean) {
      sessionStorage.setItem('studymate_pending_prompt', clean);
    }
    navigate(user ? '/tutor' : '/login');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleLaunchChat(heroPrompt);
  };

  return (
    <div className={`min-h-screen flex flex-col ${isLight ? 'text-slate-900' : 'text-zinc-100'}`}>
      {/* Strict 3-zone Top Bar Contract */}
      <header
        className={`border-b backdrop-blur-xl sticky top-0 z-30 ${
          isLight ? 'bg-white/90 border-slate-200' : 'bg-[#090a10]/86 border-white/8'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <Link
            to="/"
            className="font-display text-lg font-bold tracking-tight whitespace-nowrap shrink-0"
          >
            StudyMate AI
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
            <a
              href="#studio"
              className={`transition-colors hover:underline underline-offset-4 whitespace-nowrap shrink-0 ${
                isLight ? 'text-slate-600 hover:text-slate-950' : 'text-zinc-400 hover:text-white'
              }`}
            >
              Study Studio
            </a>
            <a
              href="#capabilities"
              className={`transition-colors hover:underline underline-offset-4 whitespace-nowrap shrink-0 ${
                isLight ? 'text-slate-600 hover:text-slate-950' : 'text-zinc-400 hover:text-white'
              }`}
            >
              Capabilities
            </a>
            <a
              href="#workflow"
              className={`transition-colors hover:underline underline-offset-4 whitespace-nowrap shrink-0 ${
                isLight ? 'text-slate-600 hover:text-slate-950' : 'text-zinc-400 hover:text-white'
              }`}
            >
              Workflow
            </a>
            <a
              href="#appearance"
              className={`transition-colors hover:underline underline-offset-4 whitespace-nowrap shrink-0 ${
                isLight ? 'text-slate-600 hover:text-slate-950' : 'text-zinc-400 hover:text-white'
              }`}
            >
              Appearance
            </a>
          </nav>

          <Link
            to={user ? '/dashboard' : '/register'}
            className="glow-btn px-4 py-2 rounded-lg text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <span>{user ? 'Open Dashboard' : 'Get Started'}</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </header>

      {/* Balanced 2-Column Hero Split */}
      <section className="max-w-7xl mx-auto w-full px-4 sm:px-6 pt-12 pb-16 sm:pt-16 sm:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className={`text-xs font-medium mb-4 ${isLight ? 'text-slate-500' : 'text-zinc-400'}`}>
              Multimodal AI tutor · Document intelligence · Spaced repetition
            </p>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.4rem] font-bold tracking-tight leading-[1.08]">
              Focused study, backed by{' '}
              <span className="gradient-text">deep reasoning</span>
            </h1>

            <p
              className={`mt-5 text-base sm:text-[17px] leading-relaxed max-w-xl ${
                isLight ? 'text-slate-600' : 'text-zinc-400'
              }`}
            >
              Upload lecture PDFs, Word files, or photos of handwritten notes. Work side-by-side with structured study guides, step-by-step derivations, adaptive quizzes, and clean document exports.
            </p>

            {/* Interactive Smart Prompt Bar */}
            <form onSubmit={handleSubmit} className="mt-8 max-w-xl">
              <div
                className={`rounded-xl border p-1.5 flex items-center gap-2 transition-colors focus-within:border-[var(--accent-mid)] ${
                  isLight ? 'bg-white border-slate-300 shadow-sm' : 'bg-[#10121b] border-white/14'
                }`}
              >
                <input
                  type="text"
                  value={heroPrompt}
                  onChange={(e) => setHeroPrompt(e.target.value)}
                  placeholder="Ask a question or paste a topic to study..."
                  className={`flex-1 bg-transparent px-3 py-2 text-sm focus:outline-none ${
                    isLight ? 'text-slate-900 placeholder:text-slate-400' : 'text-zinc-100 placeholder:text-zinc-500'
                  }`}
                />
                <button
                  type="submit"
                  className="glow-btn px-4 py-2 rounded-lg text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Ask AI</span>
                </button>
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                {QUICK_PROMPTS.map((qp) => (
                  <button
                    key={qp}
                    type="button"
                    onClick={() => handleLaunchChat(qp)}
                    className={`text-xs px-3 py-1.5 rounded-lg border transition-colors ${
                      isLight
                        ? 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                        : 'bg-white/[0.03] border-white/10 text-zinc-400 hover:bg-white/[0.08] hover:text-zinc-100'
                    }`}
                  >
                    {qp}
                  </button>
                ))}
              </div>
            </form>

            <div className="mt-7 flex flex-wrap items-center gap-4 text-sm">
              <Link
                to={user ? '/studio' : '/login'}
                className={`inline-flex items-center gap-2 font-medium transition-opacity hover:opacity-80 ${
                  isLight ? 'text-slate-800' : 'text-zinc-200'
                }`}
              >
                <BookOpen className="w-4 h-4" style={{ color: 'var(--accent-text)' }} />
                <span>{user ? 'Launch Study Studio' : 'Sign in to workspace'}</span>
              </Link>
              <span className="opacity-35" aria-hidden="true">·</span>
              <span className={`text-xs ${isLight ? 'text-slate-500' : 'text-zinc-500'}`}>
                Supports PDF, DOC, DOCX, TXT, and images
              </span>
            </div>
          </div>

          <div className="lg:col-span-6 relative rounded-2xl overflow-hidden border border-white/10 min-h-[300px] lg:min-h-[460px]">
            <SafePhoto
              src="/assets/hero_study_atelier.jpg"
              alt="Architectural study desk with open technical notebook and laptop showing structured notes"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent pointer-events-none" />
            <div className="absolute bottom-5 left-5 right-5 flex flex-wrap items-end justify-between gap-3 text-white">
              <div>
                <p className="text-xs text-white/70">Split-screen workspace</p>
                <p className="font-display text-lg font-semibold leading-snug">
                  Read the source on the left, build mastery on the right.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Asymmetric Bento Studio Showcase */}
      <section id="studio" className="max-w-7xl mx-auto w-full px-4 sm:px-6 pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div
            className={`lg:col-span-7 rounded-2xl border overflow-hidden flex flex-col ${
              isLight ? 'bg-white border-slate-200' : 'bg-[#0f111a] border-white/10'
            }`}
          >
            <div className="relative h-64 sm:h-72 overflow-hidden">
              <SafePhoto
                src="/assets/multimodal_desk_study.jpg"
                alt="Scientific textbook diagrams beside handwritten math notes on a dark slate desk"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
            </div>
            <div className="p-6 sm:p-8 flex-1 flex flex-col justify-between gap-4">
              <div>
                <p className="text-xs font-medium mb-2" style={{ color: 'var(--accent-text)' }}>
                  Multimodal Study Studio
                </p>
                <h2 className="font-display text-2xl font-bold tracking-tight">
                  Understand diagrams, equations, and handwritten notes
                </h2>
                <p className={`mt-2.5 text-sm leading-relaxed max-w-2xl ${isLight ? 'text-slate-600' : 'text-zinc-400'}`}>
                  Raw PDFs and images pass directly to Gemini multimodal analysis—not just plain text extraction—so graphs, circuits, formulas, and margin annotations stay part of every explanation.
                </p>
              </div>
              <div className={`pt-4 border-t flex flex-wrap items-center gap-x-4 gap-y-2 text-xs ${isLight ? 'border-slate-200 text-slate-600' : 'border-white/8 text-zinc-400'}`}>
                <span>Deep Notes</span>
                <span aria-hidden="true">·</span>
                <span>Feynman Explain</span>
                <span aria-hidden="true">·</span>
                <span>Interactive Quiz &amp; Flashcards</span>
                <span aria-hidden="true">·</span>
                <span>Step-by-Step Solver</span>
              </div>
            </div>
          </div>

          <div
            className={`lg:col-span-5 rounded-2xl border overflow-hidden flex flex-col ${
              isLight ? 'bg-white border-slate-200' : 'bg-[#0f111a] border-white/10'
            }`}
          >
            <div className="relative h-64 sm:h-72 overflow-hidden">
              <SafePhoto
                src="/assets/knowledge_graph_sculptural.jpg"
                alt="Architectural sculptural model representing connected knowledge nodes"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
            </div>
            <div className="p-6 sm:p-8 flex-1 flex flex-col justify-between gap-4">
              <div>
                <p className="text-xs font-medium mb-2" style={{ color: 'var(--accent-text)' }}>
                  Hybrid Retrieval &amp; Memory
                </p>
                <h2 className="font-display text-2xl font-bold tracking-tight">
                  Connect concepts across every chapter
                </h2>
                <p className={`mt-2.5 text-sm leading-relaxed ${isLight ? 'text-slate-600' : 'text-zinc-400'}`}>
                  BM25-ranked citations ground answers in your uploaded material, while SM-2 flashcards and mistake revision keep weak topics moving toward recall.
                </p>
              </div>
              <Link
                to={user ? '/analytics' : '/register'}
                className="inline-flex items-center gap-1.5 text-sm font-semibold hover:underline underline-offset-4"
                style={{ color: 'var(--accent-text)' }}
              >
                <span>Explore analytics</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Editorial Numbered Capability Index */}
      <section id="capabilities" className="max-w-7xl mx-auto w-full px-4 sm:px-6 pb-20">
        <div className={`border-t pt-14 ${isLight ? 'border-slate-200' : 'border-white/10'}`}>
          <div className="max-w-2xl mb-10">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
              Built for real coursework from first draft to exam day
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-10">
            {CAPABILITY_INDEX.map((item) => (
              <div
                key={item.num}
                className={`flex gap-4 pb-8 border-b ${isLight ? 'border-slate-200' : 'border-white/8'}`}
              >
                <span className="font-mono text-xs tabular-nums pt-1 opacity-45 shrink-0">
                  {item.num}
                </span>
                <div>
                  <div className="flex items-center gap-2 mb-1.5">
                    <item.icon className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-text)' }} />
                    <h3 className="font-display text-base font-semibold">{item.title}</h3>
                  </div>
                  <p className={`text-sm leading-relaxed ${isLight ? 'text-slate-600' : 'text-zinc-400'}`}>
                    {item.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Workflow + Mechanism to Outcome */}
      <section id="workflow" className="max-w-7xl mx-auto w-full px-4 sm:px-6 pb-20">
        <div className={`rounded-2xl border p-8 sm:p-10 ${isLight ? 'bg-white border-slate-200' : 'bg-[#0f111a] border-white/10'}`}>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div>
              <p className="font-mono text-xs tabular-nums opacity-50 mb-2">Step 01</p>
              <h3 className="font-display text-lg font-semibold">Add your materials</h3>
              <p className={`text-sm mt-1.5 leading-relaxed ${isLight ? 'text-slate-600' : 'text-zinc-400'}`}>
                Drag and drop PDFs, Word docs, Markdown, CSVs, or clear photos of board work and handwritten sheets.
              </p>
            </div>
            <div>
              <p className="font-mono text-xs tabular-nums opacity-50 mb-2">Step 02</p>
              <h3 className="font-display text-lg font-semibold">Choose a study mode</h3>
              <p className={`text-sm mt-1.5 leading-relaxed ${isLight ? 'text-slate-600' : 'text-zinc-400'}`}>
                Switch between Deep Notes, Feynman intuition, step-by-step problem solving, coding assistance, or cited chat.
              </p>
            </div>
            <div>
              <p className="font-mono text-xs tabular-nums opacity-50 mb-2">Step 03</p>
              <h3 className="font-display text-lg font-semibold">Test &amp; export</h3>
              <p className={`text-sm mt-1.5 leading-relaxed ${isLight ? 'text-slate-600' : 'text-zinc-400'}`}>
                Practice with timed MCQs and flip cards, track weak topics, and download study guides as PDF, DOCX, or TXT.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Workspace Appearance Bar & Footer */}
      <footer
        id="appearance"
        className={`mt-auto border-t ${isLight ? 'border-slate-200 bg-white/70' : 'border-white/8 bg-[#07080d]'}`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 flex flex-wrap items-center justify-between gap-6">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="font-display font-semibold text-sm">StudyMate AI</span>
            <span className="opacity-35" aria-hidden="true">·</span>
            <span className={isLight ? 'text-slate-500' : 'text-zinc-500'}>
              Multimodal learning platform powered by Google Gemini
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-1.5" role="group" aria-label="Accent color theme">
              {ACCENT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAccent(opt.id)}
                  title={`${opt.label} accent`}
                  aria-label={`${opt.label} theme`}
                  className={`w-5 h-5 rounded-full transition-transform hover:scale-110 ${
                    accent === opt.id ? 'ring-2 ring-offset-2 ring-current scale-105' : 'opacity-70'
                  }`}
                  style={{ background: opt.swatch }}
                />
              ))}
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle light and dark theme"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                isLight ? 'border-slate-200 hover:bg-slate-100 text-slate-700' : 'border-white/10 hover:bg-white/10 text-zinc-300'
              }`}
            >
              {isLight ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
              <span>{isLight ? 'Dark' : 'Light'}</span>
            </button>

            <Link
              to="/privacy"
              className={`text-xs font-medium hover:underline underline-offset-4 whitespace-nowrap shrink-0 ${
                isLight ? 'text-slate-600' : 'text-zinc-400'
              }`}
            >
              Privacy
            </Link>

            <Link
              to="/login"
              className={`text-xs font-medium hover:underline underline-offset-4 whitespace-nowrap shrink-0 ${
                isLight ? 'text-slate-600' : 'text-zinc-400'
              }`}
            >
              Sign in
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
