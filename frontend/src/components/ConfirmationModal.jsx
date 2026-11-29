import { motion, AnimatePresence } from "framer-motion";
import { CheckCircle, Copy, X } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";

export default function ConfirmationModal({
  isOpen,
  onClose,
  trackingId,
  civicPoints,
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(trackingId);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* noop */
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 backdrop-blur-sm px-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.div
            className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl p-8 text-center"
            initial={{ opacity: 0, scale: 0.85, y: 30 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 20 }}
            transition={{ type: "spring", damping: 22, stiffness: 260 }}
          >
            {/* Close */}
            <button
              onClick={onClose}
              className="absolute top-4 right-4 p-1 rounded-full text-swachh-body hover:bg-gray-100 transition-colors"
              aria-label="Close"
            >
              <X className="h-5 w-5" />
            </button>

            {/* Checkmark */}
            <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-swachh-accent">
              <CheckCircle className="h-9 w-9 text-swachh-primary" />
            </div>

            <h2 className="text-2xl font-display font-bold text-swachh-heading mb-2">
              Report Submitted Successfully!
            </h2>
            <p className="text-swachh-body text-sm mb-5">
              Your report has been received and will be reviewed shortly.
            </p>

            {/* Tracking ID */}
            <div className="flex items-center justify-center gap-2 bg-swachh-bg border border-swachh-border rounded-xl px-4 py-3 mb-4">
              <code className="text-sm font-semibold text-swachh-heading tracking-wide select-all">
                {trackingId}
              </code>
              <button
                onClick={handleCopy}
                className="p-1.5 rounded-lg hover:bg-white transition-colors"
                aria-label="Copy tracking ID"
              >
                <Copy className="h-4 w-4 text-swachh-body" />
              </button>
              {copied && (
                <span className="text-xs text-swachh-primary font-medium">
                  Copied!
                </span>
              )}
            </div>

            {/* Civic Points */}
            {civicPoints > 0 && (
              <div className="inline-flex items-center gap-1.5 bg-swachh-accent text-swachh-primary rounded-full px-4 py-1.5 text-sm font-semibold mb-6">
                🎉 +{civicPoints} Civic Points Earned!
              </div>
            )}

            {/* Buttons */}
            <div className="flex gap-3 mt-2">
              <Link
                to="/track"
                onClick={onClose}
                className="flex-1 inline-flex items-center justify-center rounded-xl bg-swachh-primary text-white font-semibold py-3 text-sm hover:bg-swachh-primary-hover transition-colors"
              >
                Track Status
              </Link>
              <button
                onClick={onClose}
                className="flex-1 inline-flex items-center justify-center rounded-xl border border-swachh-border text-swachh-body font-semibold py-3 text-sm hover:bg-gray-50 transition-colors"
              >
                Close
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
