import React from 'react';
import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import remarkGfm from 'remark-gfm';
import rehypeKatex from 'rehype-katex';
import { Check, Copy, Compass } from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext';
import 'katex/dist/katex.min.css';

interface MarkdownRendererProps {
  content: string;
}

function normalizeContent(raw: string): string {
  // Hide complete or in-progress <followups>...</followups> blocks while streaming
  const withoutFollowups = (raw || '').replace(/<followups>[\s\S]*?(?:<\/followups>|$)/gi, '');

  // Split out fenced code blocks and inline code so HTML/XML snippets inside code are never stripped
  const parts = withoutFollowups.split(/(```[\s\S]*?```|`[^`\n]+`)/g);
  return parts
    .map((part, idx) => {
      if (idx % 2 === 1) return part;
      return part
        .replace(/\\\[([\s\S]*?)\\\]/g, (_m, expr) => `$$\n${expr.trim()}\n$$`)
        .replace(/\\\(([\s\S]*?)\\\)/g, (_m, expr) => `$${expr.trim()}$`)
        .replace(/<h[1-6][^>]*>\s*(?:<strong>|<b>)?([\s\S]*?)(?:<\/strong>|<\/b>)?\s*<\/h[1-6]>/gi, '\n### $1\n')
        .replace(/<(?:strong|b)>([\s\S]*?)<\/(?:strong|b)>/gi, '**$1**')
        .replace(/<(?:em|i)>([\s\S]*?)<\/(?:em|i)>/gi, '*$1*')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/?(?:p|div|span)[^>]*>/gi, '\n');
    })
    .join('')
    .trimEnd();
}

function CodeBlock({ language, code }: { language: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-white/10 bg-zinc-950/95">
      <div className="flex items-center justify-between border-b border-white/10 bg-white/[0.04] px-3 py-1.5 text-[11px] text-zinc-400">
        <span className="font-mono uppercase tracking-wider">{language || 'code'}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-zinc-300 hover:bg-white/10 transition-colors"
        >
          {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="overflow-x-auto p-3.5 text-xs leading-relaxed text-zinc-100 !m-0 !bg-transparent">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function extractPlainText(node: React.ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractPlainText).join('');
  if (React.isValidElement(node)) {
    const props = node.props as { children?: React.ReactNode };
    return extractPlainText(props.children);
  }
  return '';
}

export function MarkdownRenderer({ content }: MarkdownRendererProps) {
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const cleaned = normalizeContent(content);

  const proseTone = isLight
    ? 'prose-slate [&_h2]:text-slate-900 [&_h3]:text-[var(--accent-text)] [&_blockquote]:text-slate-700 [&_blockquote]:bg-slate-50 [&_blockquote]:border-slate-200 [&_hr]:border-slate-200 [&_th]:border-slate-200 [&_th]:bg-slate-100 [&_td]:border-slate-200'
    : 'prose-invert [&_h2]:text-white [&_h3]:text-[var(--accent-text)] [&_blockquote]:text-zinc-300 [&_blockquote]:bg-white/[0.03] [&_blockquote]:border-white/10 [&_hr]:border-white/10 [&_th]:border-white/15 [&_th]:bg-white/5 [&_td]:border-white/10';

  return (
    <div
      className={`prose prose-sm max-w-none leading-relaxed ${proseTone} [&>*:first-child]:mt-0 [&>*:last-child]:mb-0 [&_h1]:text-lg [&_h1]:font-bold [&_h1]:mt-4 [&_h1]:mb-2 [&_h2]:text-base [&_h2]:font-bold [&_h2]:mt-4 [&_h2]:mb-1.5 [&_h3]:text-sm [&_h3]:font-semibold [&_h3]:mt-3 [&_h3]:mb-1 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:my-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:my-2 [&_li]:my-1 [&_p]:my-2 [&_blockquote]:border [&_blockquote]:rounded-xl [&_blockquote]:px-3.5 [&_blockquote]:py-2 [&_blockquote]:my-3 [&_blockquote]:not-italic [&_hr]:my-4 [&_table]:w-full [&_table]:my-3 [&_table]:border-collapse [&_table]:text-xs [&_table]:tabular-nums [&_th]:border [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:font-semibold [&_td]:border [&_td]:px-3 [&_td]:py-2 [&_.katex-display]:overflow-x-auto [&_.katex-display]:py-2`}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={{
          p({ children }) {
            const text = extractPlainText(children).trim();
            if (/^beyond your notes\s*:/i.test(text)) {
              return (
                <div
                  className={`my-3 rounded-xl border px-3.5 py-2.5 text-[13px] ${
                    isLight
                      ? 'border-amber-300 bg-amber-50 text-amber-950'
                      : 'border-amber-400/30 bg-amber-500/10 text-amber-100'
                  }`}
                >
                  <div className={`mb-1 inline-flex items-center gap-1.5 text-xs font-semibold ${isLight ? 'text-amber-700' : 'text-amber-300'}`}>
                    <Compass className="w-3.5 h-3.5" />
                    <span>Outside source material</span>
                  </div>
                  <p className="!my-0">{children}</p>
                </div>
              );
            }
            return <p>{children}</p>;
          },
          code({ className, children, ...props }) {
            const match = /language-([\w+-]+)/.exec(className || '');
            const text = String(children).replace(/\n$/, '');
            if (match || text.includes('\n')) {
              return <CodeBlock language={match?.[1] || 'text'} code={text} />;
            }
            return (
              <code
                className="rounded px-1.5 py-0.5 font-mono text-[12px]"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  color: 'var(--accent-text)',
                }}
                {...props}
              >
                {children}
              </code>
            );
          },
          pre({ children }) {
            return <>{children}</>;
          },
        }}
      >
        {cleaned}
      </ReactMarkdown>
    </div>
  );
}
