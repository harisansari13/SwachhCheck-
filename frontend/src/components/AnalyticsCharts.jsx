import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BarChart3, Building2 } from "lucide-react";

const CATEGORY_COLORS = [
  "#15803D",
  "#16A34A",
  "#0D9488",
  "#475569",
  "#D97706",
  "#0284C7",
];

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 shadow-lg text-xs">
      <p className="font-bold text-[#143322] mb-1">{label}</p>
      {payload.map((entry) => (
        <div key={entry.name} className="flex items-center justify-between gap-4 py-0.5">
          <span className="inline-flex items-center gap-1.5 text-[#475569]">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: entry.color }}
            />
            {entry.name}
          </span>
          <span className="font-bold text-[#143322]">{entry.value}</span>
        </div>
      ))}
    </div>
  );
}

export default function AnalyticsCharts({
  categoryBreakdown = [],
  wardResolutionBreakdown = [],
  activeCategoryFilter = "",
  onToggleCategory,
}) {
  return (
    <div className="grid gap-6 lg:grid-cols-2 no-print">
      {/* 1. Category Distribution Chart */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-base font-display font-bold text-[#143322] flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-[#15803D]" />
              Category Distribution
            </h3>
            <p className="text-xs text-[#475569] mt-0.5">
              AI-classified civic damage volume across categories
            </p>
          </div>
          {activeCategoryFilter && onToggleCategory && (
            <button
              type="button"
              onClick={() => onToggleCategory("")}
              className="rounded-full bg-[#DCFCE7] text-[#15803D] px-2.5 py-1 text-[11px] font-semibold hover:bg-[#15803D] hover:text-white transition-colors cursor-pointer"
            >
              Clear: {activeCategoryFilter}
            </button>
          )}
        </div>

        {categoryBreakdown.length > 0 ? (
          <>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={categoryBreakdown}
                  margin={{ top: 8, right: 12, left: -16, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="category"
                    tick={{ fill: "#475569", fontSize: 11, fontWeight: 500 }}
                    axisLine={{ stroke: "#E2E8F0" }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: "#475569", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip content={<CustomTooltip />} cursor={{ fill: "#F7F9F4" }} />
                  <Bar
                    dataKey="count"
                    name="Reports"
                    radius={[8, 8, 0, 0]}
                    maxBarSize={46}
                    onClick={(data) => {
                      if (data?.category && onToggleCategory) {
                        onToggleCategory(
                          activeCategoryFilter === data.category ? "" : data.category
                        );
                      }
                    }}
                    className="cursor-pointer"
                  >
                    {categoryBreakdown.map((entry, idx) => {
                      const isActive =
                        !activeCategoryFilter || activeCategoryFilter === entry.category;
                      return (
                        <Cell
                          key={entry.category}
                          fill={CATEGORY_COLORS[idx % CATEGORY_COLORS.length]}
                          fillOpacity={isActive ? 1 : 0.35}
                        />
                      );
                    })}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="flex flex-wrap gap-1.5 mt-3 pt-3 border-t border-[#E2E8F0]">
              {categoryBreakdown.map((item) => (
                <button
                  key={item.category}
                  type="button"
                  onClick={() =>
                    onToggleCategory?.(
                      activeCategoryFilter === item.category ? "" : item.category
                    )
                  }
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold border transition-colors cursor-pointer ${
                    activeCategoryFilter === item.category
                      ? "bg-[#15803D] text-white border-[#15803D]"
                      : "bg-[#F7F9F4] text-[#475569] border-[#E2E8F0] hover:bg-[#DCFCE7] hover:text-[#15803D]"
                  }`}
                >
                  {item.category} ({item.count})
                </button>
              ))}
            </div>
          </>
        ) : (
          <div className="h-60 flex items-center justify-center text-xs text-[#475569] bg-[#F7F9F4] rounded-xl border border-[#E2E8F0]">
            No category analytics available yet.
          </div>
        )}
      </div>

      {/* 2. Ward-wise Resolution Progress Chart */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm p-5 sm:p-6">
        <div className="mb-4">
          <h3 className="text-base font-display font-bold text-[#143322] flex items-center gap-2">
            <Building2 className="h-4 w-4 text-[#15803D]" />
            Ward-wise Resolution Progress
          </h3>
          <p className="text-xs text-[#475569] mt-0.5">
            Pending vs. In Progress vs. Resolved breakdown by municipal ward
          </p>
        </div>

        {wardResolutionBreakdown.length > 0 ? (
          <div className="h-68 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={wardResolutionBreakdown}
                margin={{ top: 8, right: 12, left: -16, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="ward"
                  tick={{ fill: "#475569", fontSize: 11, fontWeight: 500 }}
                  axisLine={{ stroke: "#E2E8F0" }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: "#475569", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<CustomTooltip />} cursor={{ fill: "#F7F9F4" }} />
                <Legend
                  wrapperStyle={{ fontSize: "11px", paddingTop: "8px" }}
                  iconType="circle"
                />
                <Bar
                  dataKey="pending"
                  name="Pending"
                  stackId="ward"
                  fill="#F59E0B"
                  maxBarSize={42}
                />
                <Bar
                  dataKey="in_progress"
                  name="In Progress"
                  stackId="ward"
                  fill="#3B82F6"
                  maxBarSize={42}
                />
                <Bar
                  dataKey="resolved"
                  name="Resolved"
                  stackId="ward"
                  fill="#15803D"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={42}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="h-68 flex items-center justify-center text-xs text-[#475569] bg-[#F7F9F4] rounded-xl border border-[#E2E8F0]">
            No ward distribution data recorded yet.
          </div>
        )}
      </div>
    </div>
  );
}
