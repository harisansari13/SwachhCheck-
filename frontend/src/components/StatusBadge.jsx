const statusConfig = {
  Pending: { bg: "bg-[#FEF3C7]", text: "text-[#92400E]" },
  "In Progress": { bg: "bg-[#DBEAFE]", text: "text-[#1E40AF]" },
  Resolved: { bg: "bg-[#DCFCE7]", text: "text-[#166534]" },
  Rejected: { bg: "bg-[#FEE2E2]", text: "text-[#991B1B]" },
};

export default function StatusBadge({ status }) {
  const cfg = statusConfig[status] || statusConfig.Pending;
  return (
    <span
      className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wide ${cfg.bg} ${cfg.text}`}
    >
      {status}
    </span>
  );
}
