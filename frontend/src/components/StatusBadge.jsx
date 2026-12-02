const statusConfig = {
  Pending: { bg: "bg-[#FEF3C7]", text: "text-[#92400E]" },
  "In Progress": { bg: "bg-[#E2E8F0]", text: "text-[#334155]" },
  Resolved: { bg: "bg-[#D7E0D4]", text: "text-[#2E4735]" },
  Rejected: { bg: "bg-[#FEE2E2]", text: "text-[#991B1B]" },
};

export default function StatusBadge({ status }) {
  const cfg = statusConfig[status] || statusConfig.Pending;
  return (
    <span
      className={`inline-flex items-center rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-wide whitespace-nowrap ${cfg.bg} ${cfg.text}`}
    >
      {status}
    </span>
  );
}
