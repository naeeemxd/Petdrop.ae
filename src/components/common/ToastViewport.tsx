import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useStore } from '../../context/StoreContext';

export function ToastViewport() {
  const { toasts, dismissToast } = useStore();

  return (
    <div
      aria-live="polite"
      className="fixed top-4 left-4 right-4 sm:left-auto sm:right-4 z-[80] space-y-2 sm:w-full sm:max-w-sm pointer-events-none"
    >
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            role="status"
            initial={{ opacity: 0, y: -12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.96 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className={`pointer-events-auto flex items-start gap-2.5 px-4 py-3 rounded-xl text-sm font-medium shadow-xl border ${
              t.tone === 'error'
                ? 'bg-red-50 text-red-900 border-red-200'
                : t.tone === 'info'
                  ? 'bg-white text-[#303A34] border-[#E5E9E3]'
                  : 'bg-[#285943] text-white border-[#1E4433]'
            }`}
          >
            {t.tone === 'error' ? (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
            ) : t.tone === 'info' ? (
              <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#285943]" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#A8C99A]" />
            )}
            <span className="flex-1 leading-snug">{t.text}</span>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              aria-label="Dismiss notification"
              className={`p-0.5 rounded shrink-0 opacity-75 hover:opacity-100 ${
                t.tone === 'error'
                  ? 'hover:bg-red-100'
                  : t.tone === 'info'
                    ? 'hover:bg-[#EEF4ED]'
                    : 'hover:bg-white/15'
              }`}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
