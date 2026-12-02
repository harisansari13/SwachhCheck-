import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";

const ToastContext = createContext(null);

const TOAST_STYLES = {
  success: {
    icon: CheckCircle2,
    badgeBg: "bg-[#D7E0D4]",
    iconColor: "text-[#425C49]",
    border: "border-[#C5D0C2]",
  },
  error: {
    icon: AlertCircle,
    badgeBg: "bg-rose-100",
    iconColor: "text-rose-700",
    border: "border-rose-200",
  },
  info: {
    icon: Info,
    badgeBg: "bg-[#E08355]/15",
    iconColor: "text-[#CC6F42]",
    border: "border-[#E6E2D8]",
  },
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (type, message, duration = 4200) => {
      if (!message) return;
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
      if (duration > 0) {
        setTimeout(() => removeToast(id), duration);
      }
    },
    [removeToast]
  );

  const api = useMemo(
    () => ({
      success: (msg, ms) => pushToast("success", msg, ms),
      error: (msg, ms) => pushToast("error", msg, ms ?? 5200),
      info: (msg, ms) => pushToast("info", msg, ms),
    }),
    [pushToast]
  );

  return (
    <ToastContext.Provider value={api}>
      {children}

      {/* Floating Toast Container */}
      <div
        className="fixed bottom-5 right-5 z-[120] flex flex-col gap-2.5 max-w-sm w-[calc(100%-2.5rem)] pointer-events-none no-print"
        aria-live="polite"
      >
        <AnimatePresence>
          {toasts.map((t) => {
            const cfg = TOAST_STYLES[t.type] || TOAST_STYLES.info;
            const Icon = cfg.icon;
            return (
              <motion.div
                key={t.id}
                initial={{ opacity: 0, y: 16, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.96 }}
                transition={{ duration: 0.22 }}
                className={`pointer-events-auto flex items-start gap-3 rounded-2xl bg-[#FCFBF8] border ${cfg.border} px-4 py-3.5 shadow-xl`}
              >
                <div
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${cfg.badgeBg}`}
                >
                  <Icon className={`h-4 w-4 ${cfg.iconColor}`} />
                </div>
                <p className="flex-1 text-xs sm:text-sm font-medium text-[#242723] leading-snug pt-0.5">
                  {t.message}
                </p>
                <button
                  type="button"
                  onClick={() => removeToast(t.id)}
                  className="rounded-lg p-1 text-[#5F645D] hover:bg-[#F5F3EE] transition-colors cursor-pointer"
                  aria-label="Close notification"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return {
      success: () => {},
      error: () => {},
      info: () => {},
    };
  }
  return ctx;
}
