import { AlertTriangle } from 'lucide-react';
import { LLMStatus } from '../types';

export function LLMConfigBanner({ status }: { status: LLMStatus | null }) {
  if (!status || status.configured) return null;

  return (
    <div className="mb-5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
      <div className="flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-semibold text-amber-100">
            AI Service Not Connected ({status.provider.toUpperCase()} / {status.model})
          </p>
          <p className="text-amber-200/85 leading-relaxed">
            {status.setup_hint || 'Connect an API key in Settings > Secrets to enable live AI responses.'}
          </p>
        </div>
      </div>
    </div>
  );
}
