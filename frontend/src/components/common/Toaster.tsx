import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useUIStore } from '../../stores/useUIStore';

const STYLES = {
  success: { icon: CheckCircle2, color: 'text-emerald-400' },
  error: { icon: XCircle, color: 'text-red-400' },
  warning: { icon: AlertTriangle, color: 'text-amber-400' },
  info: { icon: Info, color: 'text-indigo-300' },
};

export function Toaster() {
  const notifications = useUIStore((s) => s.notifications);
  const removeNotification = useUIStore((s) => s.removeNotification);

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-4 right-4 z-[60] flex w-[min(22rem,calc(100vw-2rem))] flex-col gap-2 pointer-events-none"
    >
      {notifications.map((n) => {
        const { icon: Icon, color } = STYLES[n.type];
        return (
          <div
            key={n.id}
            className="rise-in pointer-events-auto flex items-start gap-3 rounded-xl border border-white/10 bg-[#1b1b28] p-3.5 shadow-xl shadow-black/40"
          >
            <Icon size={18} className={`mt-px shrink-0 ${color}`} />
            <p className="flex-1 min-w-0 text-sm leading-snug text-zinc-200 break-words">{n.message}</p>
            <button
              type="button"
              aria-label="Dismiss"
              onClick={() => removeNotification(n.id)}
              className="shrink-0 text-zinc-500 hover:text-white"
            >
              <X size={16} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
