import { motion, AnimatePresence } from "framer-motion";
import { CheckCircle, Copy, X } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useToast } from "./ToastProvider";

export default function ConfirmationModal({
  isOpen,
  onClose,
  trackingId,
  civicPoints,
}) {
  const [copied, setCopied] = useState(false);
  const toast = useToast();

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(trackingId);
      setCopied(true);
      toast.success(`Tracking ID ${trackingId} copied to clipboard!`);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy tracking ID automatically.");
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-[#242723]/35 backdrop-blur-sm px-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.div
            className="relative w-full max-w-md bg-[#FCFBF8] border border-[#E6E2D8] rounded-3xl shadow-2xl p-8 text-center"
            initial={{ opacity: 0, scale: 0.88, y: 24 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 16 }}
            transition={{ type: "spring", damping: 24, stiffness: 280 }}
          >
            <button
              onClick={onClose}
              className="absolute top-4 right-4 p-1.5 rounded-full text-[#5F645D] hover:bg-[#F5F3EE] transition-colors cursor-pointer"
              aria-label="Close"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-[#D7E0D4]">
              <CheckCircle className="h-9 w-9 text-[#425C49]" />
            </div>

            <h2 className="text-2xl font-display font-bold text-[#242723] mb-2">
              Report Submitted!
            </h2>
            <p className="text-[#5F645D] text-sm mb-5">
              Your geotagged report is queued for municipal action. Save your tracking ID below.
            </p>

            {/* Tracking ID */}
            <div className="flex items-center justify-center gap-2 bg-[#F5F3EE] border border-[#E6E2D8] rounded-2xl px-4 py-3 mb-4">
              <code className="text-sm font-bold text-[#242723] tracking-wide select-all">
                {trackingId}
              </code>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 rounded-full bg-white border border-[#E6E2D8] px-2.5 py-1 text-[11px] font-semibold text-[#425C49] hover:bg-[#D7E0D4]/50 transition-colors cursor-pointer"
                aria-label="Copy tracking ID"
              >
                <Copy className="h-3.5 w-3.5" />
                {copied ? "Copied" : "Copy"}
              </button>
            </div>

            {civicPoints > 0 && (
              <div className="inline-flex items-center gap-1.5 bg-[#D7E0D4] text-[#242723] rounded-full px-4 py-1.5 text-xs font-semibold mb-6">
                +{civicPoints} Civic Points Earned
              </div>
            )}

            <div className="flex gap-3 mt-2">
              <Link
                to={`/track?id=${encodeURIComponent(trackingId)}`}
                onClick={onClose}
                className="flex-1 inline-flex items-center justify-center rounded-full bg-[#E08355] hover:bg-[#CC6F42] text-white font-semibold py-3 text-sm shadow-sm transition-colors"
              >
                Track Status
              </Link>
              <button
                type="button"
                onClick={onClose}
                className="flex-1 inline-flex items-center justify-center rounded-full border border-[#E6E2D8] bg-white text-[#5F645D] font-semibold py-3 text-sm hover:bg-[#F5F3EE] transition-colors cursor-pointer"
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
