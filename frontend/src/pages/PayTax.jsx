import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Copy,
  CreditCard,
  Droplets,
  Home,
  Landmark,
  Loader2,
  Printer,
  QrCode,
  Receipt,
  RefreshCw,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
  X,
} from "lucide-react";
import {
  createTaxOrder,
  fetchTaxReceipt,
  lookupTaxAccounts,
  verifyTaxPayment,
} from "../services/api";
import { useToast } from "../components/ToastProvider";

const SAMPLE_IDS = ["PROP-2026-101", "PROP-2026-102", "WTR-2026-503"];

function formatINR(amount) {
  return `₹${Number(amount || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function TaxStatusPill({ status }) {
  const isPaid = status === "Paid";
  return (
    <span
      className={`inline-flex items-center rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wide ${
        isPaid
          ? "bg-[#D7E0D4] text-[#2E4735]"
          : "bg-[#FEF3C7] text-[#92400E]"
      }`}
    >
      {status}
    </span>
  );
}

function generateIdempotencyKey() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `idem-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/* ═══════════════════════════════════════════════════════════════════════════
   GOVERNMENT PAYMENT GATEWAY MODAL
   ═══════════════════════════════════════════════════════════════════════════ */

function PaymentGatewayModal({ isOpen, order, idempotencyKey, onClose, onPaid }) {
  const toast = useToast();
  const [method, setMethod] = useState("UPI");
  const [upiId, setUpiId] = useState("citizen@okaxis");
  const [cardNumber, setCardNumber] = useState("4532 •••• •••• 8891");
  const [bankName, setBankName] = useState("State Bank of India");
  const [payerName, setPayerName] = useState(order?.owner_name || "");
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (order) {
      setPayerName(order.owner_name || "");
      setError(null);
      setVerifying(false);
    }
  }, [order]);

  if (!isOpen || !order) return null;

  const handleConfirmPayment = async (e) => {
    e.preventDefault();
    if (verifying) return;
    setVerifying(true);
    setError(null);

    try {
      const receipt = await verifyTaxPayment(
        {
          order_id: order.order_id,
          property_id: order.property_id,
          tax_type: order.tax_type,
          order_token: order.order_token,
          payment_method: method,
          payer_name: payerName.trim() || order.owner_name,
          gateway_txn_id: `${method === "UPI" ? "UPI" : method === "NetBanking" ? "NB" : "CRD"}-${Date.now().toString().slice(-8)}`,
        },
        idempotencyKey
      );
      toast.success(`Payment successful! Receipt ${receipt.receipt_no} issued.`);
      onPaid(receipt);
    } catch (err) {
      const msg = err.message || "Payment verification failed";
      setError(msg);
      toast.error(msg);
    } finally {
      setVerifying(false);
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[105] flex items-center justify-center bg-[#242723]/45 backdrop-blur-sm px-4 py-6 no-print">
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 18 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.94, y: 18 }}
          className="relative w-full max-w-lg bg-[#FCFBF8] border border-[#E6E2D8] rounded-3xl shadow-2xl overflow-hidden"
        >
          {/* Header */}
          <div className="bg-[#425C49] text-[#FCFBF8] px-6 py-5 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#D7E0D4]">
                Municipal e-Treasury Gateway
              </p>
              <h2 className="text-lg font-display font-bold mt-0.5">
                {order.tax_type} — {order.property_id}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={verifying}
              className="rounded-full bg-[#FCFBF8]/15 hover:bg-[#FCFBF8]/25 p-1.5 text-white transition-colors cursor-pointer"
              aria-label="Close payment modal"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={handleConfirmPayment} className="p-6 space-y-5">
            {/* Order Summary Strip */}
            <div className="rounded-2xl bg-[#F5F3EE] border border-[#E6E2D8] p-4 flex items-center justify-between">
              <div className="text-xs text-[#5F645D] space-y-0.5">
                <p>
                  Order ID: <strong className="font-mono text-[#242723]">{order.order_id}</strong>
                </p>
                <p>
                  Base {formatINR(order.base_amount)} + Penalty {formatINR(order.penalty_amount)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#5F645D]">
                  Total Payable
                </p>
                <p className="text-xl font-display font-extrabold text-[#242723]">
                  {formatINR(order.total_amount)}
                </p>
              </div>
            </div>

            {/* Payment Method Tabs */}
            <div>
              <label className="block text-xs font-semibold text-[#5F645D] mb-2">
                Select Payment Method
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: "UPI", label: "UPI / QR", icon: Smartphone },
                  { id: "Debit/Credit Card", label: "Card", icon: CreditCard },
                  { id: "NetBanking", label: "NetBanking", icon: Landmark },
                ].map((tab) => {
                  const Icon = tab.icon;
                  const active = method === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setMethod(tab.id)}
                      className={`flex flex-col items-center gap-1.5 rounded-2xl border py-3 px-2 text-xs font-semibold transition-all cursor-pointer ${
                        active
                          ? "bg-[#D7E0D4] border-[#425C49] text-[#242723]"
                          : "bg-white border-[#E6E2D8] text-[#5F645D] hover:bg-[#F5F3EE]"
                      }`}
                    >
                      <Icon className={`h-4 w-4 ${active ? "text-[#425C49]" : ""}`} />
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Method-Specific Input */}
            {method === "UPI" && (
              <div className="rounded-2xl bg-[#F5F3EE] border border-[#E6E2D8] p-4 flex items-center gap-4">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white border border-[#E6E2D8]">
                  <QrCode className="h-10 w-10 text-[#425C49]" />
                </div>
                <div className="flex-1">
                  <label className="block text-[11px] font-semibold text-[#5F645D] mb-1">
                    UPI ID / VPA
                  </label>
                  <input
                    type="text"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    required
                    className="w-full rounded-xl border border-[#E6E2D8] bg-white px-3 py-2 text-xs font-medium text-[#242723]"
                  />
                </div>
              </div>
            )}

            {method === "Debit/Credit Card" && (
              <div className="rounded-2xl bg-[#F5F3EE] border border-[#E6E2D8] p-4 space-y-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#5F645D] mb-1">
                    Card Number
                  </label>
                  <input
                    type="text"
                    value={cardNumber}
                    onChange={(e) => setCardNumber(e.target.value)}
                    required
                    className="w-full rounded-xl border border-[#E6E2D8] bg-white px-3 py-2 text-xs font-mono text-[#242723]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="text"
                    defaultValue="09/29"
                    aria-label="Expiry"
                    className="rounded-xl border border-[#E6E2D8] bg-white px-3 py-2 text-xs font-mono text-[#242723]"
                  />
                  <input
                    type="password"
                    defaultValue="842"
                    aria-label="CVV"
                    className="rounded-xl border border-[#E6E2D8] bg-white px-3 py-2 text-xs font-mono text-[#242723]"
                  />
                </div>
              </div>
            )}

            {method === "NetBanking" && (
              <div className="rounded-2xl bg-[#F5F3EE] border border-[#E6E2D8] p-4">
                <label className="block text-[11px] font-semibold text-[#5F645D] mb-1">
                  Select Bank
                </label>
                <select
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  className="w-full rounded-xl border border-[#E6E2D8] bg-white px-3 py-2 text-xs font-medium text-[#242723]"
                >
                  <option>State Bank of India</option>
                  <option>HDFC Bank</option>
                  <option>ICICI Bank</option>
                  <option>Axis Bank</option>
                  <option>Punjab National Bank</option>
                </select>
              </div>
            )}

            {/* Payer Name */}
            <div>
              <label className="block text-xs font-semibold text-[#5F645D] mb-1">
                Payer Name (for Official Receipt)
              </label>
              <input
                type="text"
                value={payerName}
                onChange={(e) => setPayerName(e.target.value)}
                required
                className="w-full rounded-2xl border border-[#E6E2D8] bg-[#F5F3EE] px-4 py-2.5 text-sm text-[#242723]"
              />
            </div>

            {error && (
              <div className="flex items-center gap-2 rounded-2xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-800">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                {error}
              </div>
            )}

            <div className="flex items-center justify-between text-[11px] text-[#5F645D] px-1">
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5 text-[#425C49]" />
                HMAC-SHA256 &amp; Idempotency-Key Protected
              </span>
              <span className="font-mono">{order.gateway_mode}</span>
            </div>

            <button
              type="submit"
              disabled={verifying}
              className="w-full flex items-center justify-center gap-2 rounded-full bg-[#E08355] hover:bg-[#CC6F42] text-white font-semibold py-3.5 text-sm shadow-md disabled:opacity-60 transition-colors cursor-pointer"
            >
              {verifying ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Verifying &amp; Issuing Receipt…
                </>
              ) : (
                <>
                  <ShieldCheck className="h-4 w-4" />
                  Pay {formatINR(order.total_amount)} Securely
                </>
              )}
            </button>
          </form>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   OFFICIAL MUNICIPAL RECEIPT CARD
   ═══════════════════════════════════════════════════════════════════════════ */

function OfficialReceiptCard({ receipt, onPayAnother }) {
  const toast = useToast();

  if (!receipt) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(receipt.receipt_no);
      toast.success(`Receipt ID ${receipt.receipt_no} copied!`);
    } catch {
      toast.error("Failed to copy receipt number.");
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      className="warm-card rounded-3xl overflow-hidden print-surface"
    >
      {/* Government Seal Header */}
      <div className="bg-[#425C49] text-[#FCFBF8] px-6 sm:px-8 py-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#FCFBF8]/15 border border-[#FCFBF8]/30">
            <Landmark className="h-6 w-6 text-[#FCFBF8]" />
          </span>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-[#D7E0D4]">
              SwachhCheck Municipal e-Governance
            </p>
            <h2 className="text-xl font-display font-extrabold">
              Official Municipal Tax Receipt
            </h2>
          </div>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#D7E0D4] text-[#242723] px-3.5 py-1 text-xs font-bold">
          <CheckCircle2 className="h-4 w-4 text-[#425C49]" />
          Digitally Verified
        </span>
      </div>

      <div className="p-6 sm:p-8 space-y-6">
        {/* Top Reference Strip */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-[#F5F3EE] border border-[#E6E2D8] p-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5F645D]">
              Receipt Number
            </p>
            <p className="text-lg font-mono font-extrabold text-[#242723]">
              {receipt.receipt_no}
            </p>
          </div>
          <div className="text-left sm:text-right">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5F645D]">
              Paid Date &amp; Time
            </p>
            <p className="text-sm font-semibold text-[#242723]">
              {new Date(receipt.paid_at).toLocaleString("en-IN", {
                dateStyle: "medium",
                timeStyle: "short",
              })}
            </p>
          </div>
        </div>

        {/* Details Grid */}
        <div className="grid gap-4 sm:grid-cols-2 text-sm">
          <div>
            <p className="text-xs font-semibold text-[#5F645D]">Payer / Owner Name</p>
            <p className="font-bold text-[#242723] mt-0.5">{receipt.payer_name}</p>
          </div>
          <div>
            <p className="text-xs font-semibold text-[#5F645D]">Tax Category</p>
            <p className="font-bold text-[#425C49] mt-0.5">
              {receipt.tax_type} (FY {receipt.financial_year})
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold text-[#5F645D]">Property ID / Water Consumer No.</p>
            <p className="font-mono font-semibold text-[#242723] mt-0.5">
              {receipt.property_id}
              {receipt.consumer_no ? ` · ${receipt.consumer_no}` : ""}
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold text-[#5F645D]">Municipal Ward &amp; Address</p>
            <p className="font-medium text-[#242723] mt-0.5">
              {receipt.ward ? `${receipt.ward} — ` : ""}
              {receipt.address || "Verified Municipal Record"}
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold text-[#5F645D]">Gateway Transaction ID</p>
            <p className="font-mono text-xs font-semibold text-[#242723] mt-0.5">
              {receipt.gateway_txn_id} ({receipt.payment_method})
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold text-[#5F645D]">HMAC Verification Hash</p>
            <p className="font-mono text-[11px] text-[#5F645D] truncate mt-0.5">
              {receipt.signature_hash}
            </p>
          </div>
        </div>

        {/* Itemized Amount Breakdown */}
        <div className="rounded-2xl border border-[#E6E2D8] overflow-hidden">
          <div className="bg-[#F5F3EE] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-[#5F645D] flex justify-between">
            <span>Fee Component</span>
            <span>Amount (INR)</span>
          </div>
          <div className="divide-y divide-[#E6E2D8] text-sm bg-[#FCFBF8]">
            <div className="px-4 py-3 flex justify-between">
              <span className="text-[#5F645D]">{receipt.tax_type} Base Assessment</span>
              <span className="font-semibold text-[#242723]">
                {formatINR(receipt.base_amount)}
              </span>
            </div>
            <div className="px-4 py-3 flex justify-between">
              <span className="text-[#5F645D]">Late Fee / Arrear Penalty</span>
              <span className="font-semibold text-[#242723]">
                {formatINR(receipt.penalty_amount)}
              </span>
            </div>
            <div className="px-4 py-3.5 bg-[#D7E0D4]/45 flex justify-between items-center">
              <span className="font-display font-bold text-[#242723]">
                Total Paid (INR)
              </span>
              <span className="text-lg font-display font-extrabold text-[#425C49]">
                {formatINR(receipt.total_amount)}
              </span>
            </div>
          </div>
        </div>

        {/* Receipt Action Buttons */}
        <div className="flex flex-wrap items-center gap-3 pt-1 no-print">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-full bg-[#E08355] hover:bg-[#CC6F42] text-white px-6 py-3 text-xs font-semibold shadow-sm transition-colors cursor-pointer"
          >
            <Printer className="h-4 w-4" />
            Download / Print Official Receipt
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-2 rounded-full border border-[#E6E2D8] bg-[#F5F3EE] hover:bg-[#D7E0D4] text-[#242723] px-5 py-3 text-xs font-semibold transition-colors cursor-pointer"
          >
            <Copy className="h-4 w-4 text-[#425C49]" />
            Copy Receipt ID
          </button>
          {onPayAnother && (
            <button
              type="button"
              onClick={onPayAnother}
              className="inline-flex items-center gap-2 rounded-full border border-[#E6E2D8] bg-white hover:bg-[#F5F3EE] text-[#5F645D] px-5 py-3 text-xs font-semibold transition-colors cursor-pointer ml-auto"
            >
              Back to Tax Account
            </button>
          )}
        </div>
      </div>
    </motion.div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   MAIN PAY TAX PORTAL PAGE
   ═══════════════════════════════════════════════════════════════════════════ */

export default function PayTax() {
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();

  const [query, setQuery] = useState(() => searchParams.get("q") || "");
  const [receiptQuery, setReceiptQuery] = useState(() => searchParams.get("receipt") || "");
  const [searching, setSearching] = useState(false);
  const [accounts, setAccounts] = useState([]);
  const [selectedAccount, setSelectedAccount] = useState(null);
  const [lookupError, setLookupError] = useState(null);
  const [noMatch, setNoMatch] = useState(false);

  const [creatingOrderFor, setCreatingOrderFor] = useState(null);
  const [activeOrder, setActiveOrder] = useState(null);
  const [activeIdemKey, setActiveIdemKey] = useState(null);
  const [issuedReceipt, setIssuedReceipt] = useState(null);

  const runSearch = useCallback(
    async (rawQ) => {
      const q = (rawQ || "").trim();
      if (q.length < 2) return;
      setSearching(true);
      setLookupError(null);
      setNoMatch(false);
      setIssuedReceipt(null);

      try {
        const list = await lookupTaxAccounts(q);
        setAccounts(list);
        if (list.length === 0) {
          setSelectedAccount(null);
          setNoMatch(true);
        } else {
          setSelectedAccount(list[0]);
        }
      } catch (err) {
        const msg = err.message || "Lookup failed";
        setLookupError(msg);
        toast.error(msg);
      } finally {
        setSearching(false);
      }
    },
    [toast]
  );

  const runReceiptVerify = useCallback(
    async (rawNo) => {
      const rNo = (rawNo || "").trim();
      if (!rNo) return;
      setSearching(true);
      setLookupError(null);
      setNoMatch(false);
      try {
        const rec = await fetchTaxReceipt(rNo);
        if (!rec) {
          setNoMatch(true);
          toast.error(`Receipt ${rNo} not found.`);
        } else {
          setIssuedReceipt(rec);
          toast.success(`Verified receipt ${rec.receipt_no}`);
        }
      } catch (err) {
        toast.error(err.message || "Could not verify receipt");
      } finally {
        setSearching(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    const rParam = searchParams.get("receipt");
    const qParam = searchParams.get("q");
    if (rParam) {
      setReceiptQuery(rParam);
      runReceiptVerify(rParam);
    } else if (qParam) {
      setQuery(qParam);
      runSearch(qParam);
    } else {
      // Load default showcase household immediately for smooth UX
      runSearch("PROP-2026-101");
      setQuery("PROP-2026-101");
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (!query.trim()) return;
    setSearchParams({ q: query.trim() });
    runSearch(query.trim());
  };

  const handleSampleClick = (id) => {
    setQuery(id);
    setSearchParams({ q: id });
    runSearch(id);
  };

  const handleStartPayment = async (taxType) => {
    if (!selectedAccount || creatingOrderFor) return;
    setCreatingOrderFor(taxType);
    const idemKey = generateIdempotencyKey();

    try {
      const order = await createTaxOrder(
        { property_id: selectedAccount.property_id, tax_type: taxType },
        idemKey
      );
      setActiveIdemKey(idemKey);
      setActiveOrder(order);
    } catch (err) {
      toast.error(err.message || "Could not start payment");
    } finally {
      setCreatingOrderFor(null);
    }
  };

  const handlePaymentSuccess = (receipt) => {
    setActiveOrder(null);
    setIssuedReceipt(receipt);
    // Refresh household account state behind the scenes
    if (selectedAccount) {
      lookupTaxAccounts(selectedAccount.property_id)
        .then((list) => {
          if (list?.[0]) setSelectedAccount(list[0]);
        })
        .catch(() => {});
    }
  };

  const gharTotal =
    selectedAccount && selectedAccount.ghar_patti_status !== "Paid"
      ? Number(selectedAccount.ghar_patti_due || 0) +
        Number(selectedAccount.ghar_patti_penalty || 0)
      : 0;
  const nulTotal =
    selectedAccount && selectedAccount.nul_patti_status !== "Paid"
      ? Number(selectedAccount.nul_patti_due || 0) +
        Number(selectedAccount.nul_patti_penalty || 0)
      : 0;
  const combinedTotal = gharTotal + nulTotal;

  return (
    <section className="py-10 sm:py-14">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Page Header */}
        <div className="text-center space-y-2.5 no-print">
          <span className="inline-flex items-center gap-2 rounded-full bg-[#D7E0D4] px-4 py-1 text-xs font-bold text-[#242723]">
            <Landmark className="h-3.5 w-3.5 text-[#425C49]" />
            Municipal e-Treasury Portal
          </span>
          <h1 className="text-3xl sm:text-4xl font-display font-extrabold text-[#242723]">
            Nul Patti &amp; Ghar Patti Tax Portal
          </h1>
          <p className="text-[#5F645D] max-w-2xl mx-auto text-sm sm:text-base">
            Look up your Property Tax (Ghar Patti) and Water Supply Tax (Nul Patti) dues,
            pay securely online, and download your digitally verified municipal receipt.
          </p>
        </div>

        {/* Lookup & Receipt Verification Card */}
        <div className="warm-card rounded-3xl p-6 sm:p-7 space-y-4 no-print">
          <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-[#5F645D]/70" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search Property ID (PROP-2026-101), Water No. (WTR-2026-501), or Owner Name"
                className="w-full rounded-full border border-[#E6E2D8] bg-[#F5F3EE] pl-11 pr-4 py-3 text-sm text-[#242723] placeholder:text-[#5F645D]/55 focus:outline-none focus:ring-2 focus:ring-[#425C49]/25 focus:border-[#425C49]"
              />
            </div>
            <button
              type="submit"
              disabled={searching}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-[#425C49] hover:bg-[#354C3B] text-white px-7 py-3 text-sm font-semibold shadow-sm disabled:opacity-60 transition-colors cursor-pointer"
            >
              {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : "Fetch Dues"}
            </button>
          </form>

          {/* Demo Household Pills + Receipt Verifier */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#5F645D] inline-flex items-center gap-1">
                <Sparkles className="h-3 w-3 text-[#425C49]" />
                Demo Households:
              </span>
              {SAMPLE_IDS.map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleSampleClick(id)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                    selectedAccount?.property_id === id || selectedAccount?.consumer_no === id
                      ? "bg-[#425C49] text-white"
                      : "bg-[#D7E0D4] text-[#242723] hover:bg-[#C5D0C2]"
                  }`}
                >
                  {id}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                runReceiptVerify(receiptQuery);
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={receiptQuery}
                onChange={(e) => setReceiptQuery(e.target.value)}
                placeholder="Verify SWC-TAX-..."
                className="w-40 rounded-full border border-[#E6E2D8] bg-[#F5F3EE] px-3.5 py-1.5 text-xs text-[#242723] placeholder:text-[#5F645D]/50"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-full border border-[#E6E2D8] bg-white hover:bg-[#D7E0D4]/60 px-3 py-1.5 text-xs font-semibold text-[#425C49] cursor-pointer"
              >
                <Receipt className="h-3.5 w-3.5" />
                Verify
              </button>
            </form>
          </div>
        </div>

        {/* Lookup Error / Empty */}
        {lookupError && (
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-rose-50 border border-rose-200 px-5 py-4 text-sm text-rose-800 no-print">
            <span className="inline-flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              {lookupError}
            </span>
            <button
              type="button"
              onClick={() => runSearch(query)}
              className="inline-flex items-center gap-1 rounded-full bg-white border border-rose-200 px-3 py-1 text-xs font-semibold cursor-pointer"
            >
              <RefreshCw className="h-3 w-3" />
              Retry
            </button>
          </div>
        )}

        {noMatch && !issuedReceipt && (
          <div className="rounded-2xl bg-amber-50 border border-amber-200 px-5 py-4 text-sm text-amber-900 flex items-center gap-2.5 no-print">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
            No municipal record matched your search. Try{" "}
            <button
              type="button"
              onClick={() => handleSampleClick("PROP-2026-101")}
              className="underline font-semibold cursor-pointer"
            >
              PROP-2026-101
            </button>
            .
          </div>
        )}

        {/* Official Receipt View */}
        {issuedReceipt && (
          <OfficialReceiptCard
            receipt={issuedReceipt}
            onPayAnother={() => setIssuedReceipt(null)}
          />
        )}

        {/* Account Selector (if multiple owner matches) & Tax Breakdown */}
        {!issuedReceipt && selectedAccount && (
          <div className="space-y-6">
            {accounts.length > 1 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-[#5F645D]">
                  Matching Accounts ({accounts.length}):
                </span>
                {accounts.map((acc) => (
                  <button
                    key={acc.property_id}
                    type="button"
                    onClick={() => setSelectedAccount(acc)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold border transition-colors cursor-pointer ${
                      selectedAccount.property_id === acc.property_id
                        ? "bg-[#425C49] text-white border-[#425C49]"
                        : "bg-[#FCFBF8] text-[#242723] border-[#E6E2D8] hover:bg-[#D7E0D4]"
                    }`}
                  >
                    {acc.property_id} · {acc.owner_name}
                  </button>
                ))}
              </div>
            )}

            {/* Household Summary Card */}
            <div className="warm-card rounded-3xl p-6 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-[#D7E0D4] px-3 py-0.5 text-[11px] font-bold text-[#242723]">
                    {selectedAccount.ward}
                  </span>
                  <span className="text-xs font-mono font-semibold text-[#5F645D]">
                    {selectedAccount.property_id} · {selectedAccount.consumer_no}
                  </span>
                </div>
                <h2 className="text-xl font-display font-extrabold text-[#242723]">
                  {selectedAccount.owner_name}
                </h2>
                <p className="text-xs text-[#5F645D]">
                  {selectedAccount.address} · Area: {selectedAccount.property_area_sqft} sq.ft. · Phone:{" "}
                  <span className="font-mono">{selectedAccount.masked_phone || "—"}</span>
                </p>
              </div>

              <div className="rounded-2xl bg-[#F5F3EE] border border-[#E6E2D8] px-5 py-3 text-right">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#5F645D]">
                  Total Pending Dues
                </p>
                <p className="text-2xl font-display font-extrabold text-[#242723]">
                  {formatINR(combinedTotal)}
                </p>
              </div>
            </div>

            {/* Split Tax Breakdown Cards */}
            <div className="grid gap-6 md:grid-cols-2">
              {/* 1. Ghar Patti (Property Tax) */}
              <div className="warm-card rounded-3xl p-6 sm:p-7 flex flex-col justify-between space-y-6">
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#D7E0D4]">
                        <Home className="h-5 w-5 text-[#425C49]" />
                      </span>
                      <div>
                        <h3 className="text-lg font-display font-bold text-[#242723]">
                          Ghar Patti (Property Tax)
                        </h3>
                        <p className="text-xs text-[#5F645D]">
                          FY {selectedAccount.financial_year} · ID {selectedAccount.property_id}
                        </p>
                      </div>
                    </div>
                    <TaxStatusPill status={selectedAccount.ghar_patti_status} />
                  </div>

                  <div className="rounded-2xl bg-[#F5F3EE] border border-[#E6E2D8] p-4 space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-[#5F645D]">Base Property Tax</span>
                      <span className="font-semibold text-[#242723]">
                        {formatINR(selectedAccount.ghar_patti_due)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#5F645D]">Late Penalty</span>
                      <span className="font-semibold text-[#242723]">
                        {formatINR(selectedAccount.ghar_patti_penalty)}
                      </span>
                    </div>
                    <div className="border-t border-[#E6E2D8] pt-2 flex justify-between font-bold text-[#242723]">
                      <span>Net Ghar Patti Payable</span>
                      <span>{formatINR(gharTotal)}</span>
                    </div>
                  </div>
                </div>

                {selectedAccount.ghar_patti_status === "Paid" ? (
                  <div className="rounded-full bg-[#D7E0D4] text-[#2E4735] py-3 text-center text-xs font-bold">
                    ✓ Ghar Patti Paid for FY {selectedAccount.financial_year}
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={Boolean(creatingOrderFor)}
                    onClick={() => handleStartPayment("Ghar Patti")}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#E08355] hover:bg-[#CC6F42] text-white font-semibold py-3 text-sm shadow-sm disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {creatingOrderFor === "Ghar Patti" ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Building2 className="h-4 w-4" />
                    )}
                    Pay Ghar Patti ({formatINR(gharTotal)})
                  </button>
                )}
              </div>

              {/* 2. Nul Patti (Water Supply Tax) */}
              <div className="warm-card rounded-3xl p-6 sm:p-7 flex flex-col justify-between space-y-6">
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#D7E0D4]">
                        <Droplets className="h-5 w-5 text-[#425C49]" />
                      </span>
                      <div>
                        <h3 className="text-lg font-display font-bold text-[#242723]">
                          Nul Patti (Water Supply Tax)
                        </h3>
                        <p className="text-xs text-[#5F645D]">
                          FY {selectedAccount.financial_year} · Water No. {selectedAccount.consumer_no}
                        </p>
                      </div>
                    </div>
                    <TaxStatusPill status={selectedAccount.nul_patti_status} />
                  </div>

                  <div className="rounded-2xl bg-[#F5F3EE] border border-[#E6E2D8] p-4 space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-[#5F645D]">Base Water Supply Fee</span>
                      <span className="font-semibold text-[#242723]">
                        {formatINR(selectedAccount.nul_patti_due)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#5F645D]">Late Penalty</span>
                      <span className="font-semibold text-[#242723]">
                        {formatINR(selectedAccount.nul_patti_penalty)}
                      </span>
                    </div>
                    <div className="border-t border-[#E6E2D8] pt-2 flex justify-between font-bold text-[#242723]">
                      <span>Net Nul Patti Payable</span>
                      <span>{formatINR(nulTotal)}</span>
                    </div>
                  </div>
                </div>

                {selectedAccount.nul_patti_status === "Paid" ? (
                  <div className="rounded-full bg-[#D7E0D4] text-[#2E4735] py-3 text-center text-xs font-bold">
                    ✓ Nul Patti Paid for FY {selectedAccount.financial_year}
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={Boolean(creatingOrderFor)}
                    onClick={() => handleStartPayment("Nul Patti")}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#E08355] hover:bg-[#CC6F42] text-white font-semibold py-3 text-sm shadow-sm disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {creatingOrderFor === "Nul Patti" ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Droplets className="h-4 w-4" />
                    )}
                    Pay Nul Patti ({formatINR(nulTotal)})
                  </button>
                )}
              </div>
            </div>

            {/* Combined Pay Both Taxes Banner */}
            {gharTotal > 0 && nulTotal > 0 && (
              <div className="rounded-3xl bg-[#849983] text-[#FCFBF8] p-6 flex flex-wrap items-center justify-between gap-4 shadow-md">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#D7E0D4]">
                    Single-Click Combined Settlement
                  </p>
                  <p className="text-lg font-display font-bold mt-0.5">
                    Clear both Ghar Patti &amp; Nul Patti together in one receipt
                  </p>
                </div>
                <button
                  type="button"
                  disabled={Boolean(creatingOrderFor)}
                  onClick={() => handleStartPayment("Both")}
                  className="inline-flex items-center gap-2 rounded-full bg-[#E08355] hover:bg-[#CC6F42] text-white px-7 py-3.5 text-sm font-bold shadow-md disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {creatingOrderFor === "Both" ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ShieldCheck className="h-4 w-4" />
                  )}
                  Pay Both Taxes ({formatINR(combinedTotal)})
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Government Payment Gateway Modal */}
      <PaymentGatewayModal
        isOpen={Boolean(activeOrder)}
        order={activeOrder}
        idempotencyKey={activeIdemKey}
        onClose={() => setActiveOrder(null)}
        onPaid={handlePaymentSuccess}
      />
    </section>
  );
}
