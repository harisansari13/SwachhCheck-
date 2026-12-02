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
  "#425C49",
  "#E08355",
  "#849983",
  "#5F645D",
  "#C5D0C2",
  "#CC6F42",
];

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-2xl border border-[#E6E2D8] bg-[#FCFBF8] px-3.5 py-2.5 shadow-lg text-xs">
      <p className="font-bold text-[#242723] mb-1">{label}</p>
      {payload.map((entry) => (
        <div key={entry.name} className="flex items-center justify-between gap-4 py-0.5">
          <span className="inline-flex items-center gap-1.5 text-[#5F645D]">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: entry.color }}
            />
            {entry.name}
          </span>
          <span className="font-bold text-[#242723]">{entry.value}</span>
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
      {/* 1. Complaints by Category */}
      <div className="warm-card rounded-3xl p-6">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-base font-display font-bold text-[#242723] flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#D7E0D4]">
                <BarChart3 className="h-4 w-4 text-[#425C49]" />
              </span>
              Complaints by Category
            </h3>
            <p className="text-xs text-[#5F645D] mt-1">
              AI-classified civic damage volume across categories
            </p>
          </div>
          {activeCategoryFilter && onToggleCategory && (
            <button
              type="button"
              onClick={() => onToggleCategory("")}
              className="rounded-full bg-[#D7E0D4] text-[#242723] px-3 py-1 text-[11px] font-semibold hover:bg-[#425C49] hover:text-white transition-colors cursor-pointer"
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
                  <CartesianGrid strokeDasharray="3 3" stroke="#E6E2D8" vertical={false} />
                  <XAxis
                    dataKey="category"
                    tick={{ fill: "#5F645D", fontSize: 11, fontWeight: 500 }}
                    axisLine={{ stroke: "#E6E2D8" }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: "#5F645D", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip content={<CustomTooltip />} cursor={{ fill: "#F5F3EE" }} />
                  <Bar
                    dataKey="count"
                    name="Reports"
                    radius={[10, 10, 0, 0]}
                    maxBarSize={44}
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
            <div className="flex flex-wrap gap-1.5 mt-3 pt-3 border-t border-[#E6E2D8]">
              {categoryBreakdown.map((item) => (
                <button
                  key={item.category}
                  type="button"
                  onClick={() =>
                    onToggleCategory?.(
                      activeCategoryFilter === item.category ? "" : item.category
                    )
                  }
                  className={`rounded-full px-3 py-1 text-[11px] font-semibold border transition-colors cursor-pointer ${
                    activeCategoryFilter === item.category
                      ? "bg-[#425C49] text-white border-[#425C49]"
                      : "bg-[#F5F3EE] text-[#5F645D] border-[#E6E2D8] hover:bg-[#D7E0D4] hover:text-[#242723]"
                  }`}
                >
                  {item.category} ({item.count})
                </button>
              ))}
            </div>
          </>
        ) : (
          <div className="h-60 flex items-center justify-center text-xs text-[#5F645D] bg-[#F5F3EE] rounded-2xl border border-[#E6E2D8]">
            No category analytics available yet.
          </div>
        )}
      </div>

      {/* 2. Ward-wise Resolution Progress */}
      <div className="warm-card rounded-3xl p-6">
        <div className="mb-4">
          <h3 className="text-base font-display font-bold text-[#242723] flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#D7E0D4]">
              <Building2 className="h-4 w-4 text-[#425C49]" />
            </span>
            Ward-wise Resolution Progress
          </h3>
          <p className="text-xs text-[#5F645D] mt-1">
            Resolved vs. active issues across municipal wards
          </p>
        </div>

        {wardResolutionBreakdown.length > 0 ? (
          <div className="h-68 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={wardResolutionBreakdown}
                margin={{ top: 8, right: 12, left: -16, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E6E2D8" vertical={false} />
                <XAxis
                  dataKey="ward"
                  tick={{ fill: "#5F645D", fontSize: 11, fontWeight: 500 }}
                  axisLine={{ stroke: "#E6E2D8" }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: "#5F645D", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<CustomTooltip />} cursor={{ fill: "#F5F3EE" }} />
                <Legend
                  wrapperStyle={{ fontSize: "11px", paddingTop: "8px" }}
                  iconType="circle"
                />
                <Bar
                  dataKey="pending"
                  name="Pending"
                  stackId="ward"
                  fill="#E08355"
                  maxBarSize={42}
                />
                <Bar
                  dataKey="in_progress"
                  name="In Progress"
                  stackId="ward"
                  fill="#849983"
                  maxBarSize={42}
                />
                <Bar
                  dataKey="resolved"
                  name="Resolved"
                  stackId="ward"
                  fill="#425C49"
                  radius={[8, 8, 0, 0]}
                  maxBarSize={42}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="h-68 flex items-center justify-center text-xs text-[#5F645D] bg-[#F5F3EE] rounded-2xl border border-[#E6E2D8]">
            No ward distribution data recorded yet.
          </div>
        )}
      </div>
    </div>
  );
}
