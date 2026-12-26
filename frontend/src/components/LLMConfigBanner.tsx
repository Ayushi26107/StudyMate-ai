import { AlertTriangle, Terminal } from 'lucide-react';
import { LLMStatus } from '../types';

export function LLMConfigBanner({ status }: { status: LLMStatus | null }) {
  if (!status || status.configured) return null;

  return (
    <div className="mb-5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
      <div className="flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
        <div className="space-y-1.5">
          <p className="font-semibold text-amber-100">
            AI Provider Configuration Required ({status.provider.toUpperCase()} / {status.model})
          </p>
          <p className="text-amber-200/80 leading-relaxed">
            {status.setup_hint || 'Set LLM_API_KEY in your .env file to enable live AI generation.'}
          </p>
          <div className="flex items-center gap-2 text-xs font-mono bg-black/30 rounded-lg px-3 py-2 border border-amber-500/20 text-amber-100">
            <Terminal className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>LLM_PROVIDER=openai &nbsp;|&nbsp; LLM_API_KEY=sk-... &nbsp;|&nbsp; LLM_MODEL=gpt-4o-mini</span>
          </div>
        </div>
      </div>
    </div>
  );
}
