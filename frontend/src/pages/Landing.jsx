import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowRight,
  BarChart3,
  Camera,
  CheckCircle2,
  Cpu,
  Gauge,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { fetchAnalyticsSummary } from "../services/api";

function useCounter(target, duration = 1200) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!target) {
      setCount(0);
      return;
    }
    let start = 0;
    const step = Math.max(1, Math.ceil(target / (duration / 16)));
    const id = setInterval(() => {
      start += step;
      if (start >= target) {
        setCount(target);
        clearInterval(id);
      } else {
        setCount(start);
      }
    }, 16);
    return () => clearInterval(id);
  }, [target, duration]);
  return count;
}

function StepCard({ num, icon: Icon, title, desc, delay }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.45, delay }}
      className="relative warm-card rounded-3xl p-8 text-center hover:shadow-lg transition-shadow"
    >
      <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-[#D7E0D4] border border-[#C5D0C2]">
        <Icon className="h-6 w-6 text-[#425C49]" />
      </div>
      <span className="inline-block rounded-full bg-[#F5F3EE] border border-[#E6E2D8] px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#5F645D] mb-2">
        Step 0{num}
      </span>
      <h3 className="text-lg font-display font-bold text-[#242723] mb-2">
        {title}
      </h3>
      <p className="text-sm text-[#5F645D] leading-relaxed">{desc}</p>
    </motion.div>
  );
}

export default function Landing() {
  const [summary, setSummary] = useState({
    total_complaints: 0,
    resolved_count: 0,
    resolved: 0,
    resolved_rate: 0,
    avg_resolution_hours: 0,
  });
  const [loadingStats, setLoadingStats] = useState(true);
  const [statsError, setStatsError] = useState(false);

  const loadSummary = useCallback(() => {
    setLoadingStats(true);
    setStatsError(false);
    fetchAnalyticsSummary()
      .then((data) => setSummary(data))
      .catch(() => setStatsError(true))
      .finally(() => setLoadingStats(false));
  }, []);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  const totalCount = useCounter(summary.total_complaints || 0);
  const resolvedCount = useCounter(summary.resolved_count ?? summary.resolved ?? 0);
  const avgSpeedLabel =
    summary.avg_resolution_hours > 0 ? `${summary.avg_resolution_hours} hrs` : "—";

  return (
    <>
      {/* ────── SPLIT EDITORIAL HERO ────── */}
      <section className="relative overflow-hidden py-14 sm:py-20 lg:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            {/* Left Column: Editorial Headline + CTAs + Trust Badges */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
              className="lg:col-span-6 space-y-6"
            >
              <span className="inline-flex items-center gap-2 rounded-full bg-[#D7E0D4] px-4 py-1.5 text-xs font-semibold text-[#242723]">
                <Sparkles className="h-3.5 w-3.5 text-[#425C49]" />
                AI-Assisted Municipal Cleanliness
              </span>

              <h1 className="text-4xl sm:text-5xl lg:text-[3.4rem] font-display font-extrabold tracking-tight text-[#242723] leading-[1.08]">
                Report. Detect.{" "}
                <span className="text-[#425C49]">Resolve.</span>
              </h1>

              <p className="max-w-xl text-base sm:text-lg text-[#5F645D] leading-relaxed">
                Spot potholes, overflowing garbage heaps, or road hazards in seconds.
                SwachhCheck pairs YOLOv8 computer vision with exact GPS pinpointing to
                turn citizen reports into verified municipal action.
              </p>

              {/* CTAs */}
              <div className="flex flex-wrap items-center gap-3.5 pt-1">
                <Link
                  to="/report"
                  className="inline-flex items-center gap-2 rounded-full bg-[#E08355] hover:bg-[#CC6F42] px-7 py-3.5 text-sm font-semibold text-white shadow-md transition-colors"
                >
                  Report Civic Issue
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/admin"
                  className="inline-flex items-center gap-2 rounded-full border border-[#425C49]/35 bg-[#FCFBF8] hover:bg-[#D7E0D4]/50 px-7 py-3.5 text-sm font-semibold text-[#425C49] transition-colors"
                >
                  Admin Command Center
                </Link>
              </div>

              {/* 3 Compact Circular Sage-Icon Trust Badges */}
              <div className="flex flex-wrap items-center gap-5 pt-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#D7E0D4]">
                    <Cpu className="h-4 w-4 text-[#425C49]" />
                  </span>
                  <span className="text-xs font-semibold text-[#242723]">
                    YOLOv8 Vision
                  </span>
                </div>

                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#D7E0D4]">
                    <MapPin className="h-4 w-4 text-[#425C49]" />
                  </span>
                  <span className="text-xs font-semibold text-[#242723]">
                    GPS Pinpoint
                  </span>
                </div>

                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#D7E0D4]">
                    <ShieldCheck className="h-4 w-4 text-[#425C49]" />
                  </span>
                  <span className="text-xs font-semibold text-[#242723]">
                    Verified Cleanup
                  </span>
                </div>
              </div>
            </motion.div>

            {/* Right Column: Organic Curved Sage Backdrop + Live Civic Showcase Card */}
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.55, delay: 0.12 }}
              className="lg:col-span-6 relative"
            >
              {/* Curved organic sage backdrop */}
              <div className="relative rounded-[2.5rem] bg-[#C5D0C2] p-6 sm:p-8 shadow-inner">
                {/* Floating Soft Sage AI Verified Badge */}
                <div className="absolute -top-3.5 right-6 z-10 inline-flex items-center gap-1.5 rounded-full bg-[#D7E0D4] border border-[#FCFBF8] px-4 py-1.5 text-xs font-bold text-[#242723] shadow-md">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#425C49]" />
                  AI Verified
                </div>

                {/* Crisp Rounded Showcase Card */}
                <div className="rounded-3xl bg-[#FCFBF8] border border-[#E6E2D8] p-5 sm:p-6 shadow-xl space-y-5">
                  <div className="flex items-center justify-between gap-3 border-b border-[#E6E2D8] pb-4">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5F645D]">
                        Live Inspection Snapshot
                      </p>
                      <p className="text-base font-display font-bold text-[#242723] mt-0.5">
                        SWC-2026-0142 · Ward 14
                      </p>
                    </div>
                    <span className="rounded-full bg-[#D7E0D4] text-[#242723] px-3 py-1 text-[11px] font-bold">
                      Resolved
                    </span>
                  </div>

                  {/* Stylized Detection Preview */}
                  <div className="relative rounded-2xl bg-[#F5F3EE] border border-[#E6E2D8] p-5 overflow-hidden">
                    <div className="flex items-center justify-between text-xs text-[#5F645D] mb-3">
                      <span className="font-medium">Ground-Plane AI Scan</span>
                      <span className="font-mono font-semibold text-[#425C49]">
                        118 ms
                      </span>
                    </div>
                    <div className="relative h-32 rounded-xl bg-gradient-to-br from-[#D7E0D4]/60 via-[#F5F3EE] to-[#C5D0C2]/50 border border-[#E6E2D8] flex items-center justify-center">
                      <div className="rounded-xl border-2 border-[#425C49] bg-[#425C49]/10 px-6 py-4 text-center relative">
                        <span className="absolute -top-3 left-2 rounded-full bg-[#425C49] px-2.5 py-0.5 text-[10px] font-bold text-white">
                          Garbage · 89%
                        </span>
                        <p className="text-xs font-semibold text-[#242723]">
                          Foreground Heap Localized
                        </p>
                        <p className="text-[11px] text-[#5F645D] mt-0.5">
                          28.6315° N, 77.2167° E
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Mini Progress Footer inside Showcase */}
                  <div className="grid grid-cols-3 gap-3 text-center">
                    <div className="rounded-2xl bg-[#F5F3EE] border border-[#E6E2D8] px-3 py-2.5">
                      <p className="text-[10px] font-semibold uppercase text-[#5F645D]">
                        Category
                      </p>
                      <p className="text-xs font-bold text-[#242723] mt-0.5">
                        Garbage
                      </p>
                    </div>
                    <div className="rounded-2xl bg-[#F5F3EE] border border-[#E6E2D8] px-3 py-2.5">
                      <p className="text-[10px] font-semibold uppercase text-[#5F645D]">
                        Priority
                      </p>
                      <p className="text-xs font-bold text-[#CC6F42] mt-0.5">
                        3x Reported
                      </p>
                    </div>
                    <div className="rounded-2xl bg-[#F5F3EE] border border-[#E6E2D8] px-3 py-2.5">
                      <p className="text-[10px] font-semibold uppercase text-[#5F645D]">
                        Cleanup Proof
                      </p>
                      <p className="text-xs font-bold text-[#425C49] mt-0.5">
                        Before &amp; After
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* ────── CONSOLIDATED DEEP MUTED SAGE ACCOUNTABILITY SHOWCASE ────── */}
      <section className="pb-16 sm:pb-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl bg-[#849983] p-6 sm:p-10 shadow-md">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
              <div>
                <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-[#FCFBF8]/90">
                  <span className="h-2 w-2 rounded-full bg-[#FCFBF8] animate-pulse" />
                  Live Municipal Accountability
                </p>
                <h2 className="text-2xl sm:text-3xl font-display font-extrabold text-[#FCFBF8] mt-1">
                  Transparent Civic Impact
                </h2>
              </div>

              {statsError && (
                <button
                  type="button"
                  onClick={loadSummary}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#FCFBF8]/20 hover:bg-[#FCFBF8]/30 px-4 py-1.5 text-xs font-semibold text-[#FCFBF8] transition-colors cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Retry Sync
                </button>
              )}
            </div>

            <div className="grid gap-5 sm:grid-cols-3">
              {/* Card 1 */}
              <div className="rounded-3xl bg-[#FCFBF8] border border-[#E6E2D8] p-6 shadow-sm">
                <div className="flex items-center gap-3 mb-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#D7E0D4]">
                    <BarChart3 className="h-5 w-5 text-[#425C49]" />
                  </span>
                  <span className="text-sm font-medium text-[#5F645D]">
                    Total Reported
                  </span>
                </div>
                {loadingStats ? (
                  <div className="h-9 w-24 rounded-xl bg-[#E6E2D8]/70 animate-pulse" />
                ) : (
                  <p className="text-3xl font-display font-extrabold text-[#242723]">
                    {totalCount.toLocaleString()}
                  </p>
                )}
              </div>

              {/* Card 2 */}
              <div className="rounded-3xl bg-[#FCFBF8] border border-[#E6E2D8] p-6 shadow-sm">
                <div className="flex items-center gap-3 mb-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#D7E0D4]">
                    <ShieldCheck className="h-5 w-5 text-[#425C49]" />
                  </span>
                  <span className="text-sm font-medium text-[#5F645D]">
                    Issues Resolved
                  </span>
                </div>
                {loadingStats ? (
                  <div className="h-9 w-28 rounded-xl bg-[#E6E2D8]/70 animate-pulse" />
                ) : (
                  <p className="text-3xl font-display font-extrabold text-[#425C49]">
                    {resolvedCount.toLocaleString()}
                    <span className="ml-2 text-xs font-semibold text-[#5F645D]">
                      ({summary.resolved_rate ?? 0}%)
                    </span>
                  </p>
                )}
              </div>

              {/* Card 3 */}
              <div className="rounded-3xl bg-[#FCFBF8] border border-[#E6E2D8] p-6 shadow-sm">
                <div className="flex items-center gap-3 mb-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#D7E0D4]">
                    <Gauge className="h-5 w-5 text-[#425C49]" />
                  </span>
                  <span className="text-sm font-medium text-[#5F645D]">
                    Avg Resolution Speed
                  </span>
                </div>
                {loadingStats ? (
                  <div className="h-9 w-24 rounded-xl bg-[#E6E2D8]/70 animate-pulse" />
                ) : (
                  <p className="text-3xl font-display font-extrabold text-[#242723]">
                    {avgSpeedLabel}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ────── HOW IT WORKS ────── */}
      <section className="py-14 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl sm:text-4xl font-display font-extrabold text-[#242723]">
              How It Works
            </h2>
            <p className="mt-2.5 text-[#5F645D]">
              Three thoughtful steps from street photo to verified resolution.
            </p>
          </div>

          <div className="grid gap-8 sm:grid-cols-3">
            <StepCard
              num={1}
              icon={Camera}
              title="Capture"
              desc="Snap a photo from your camera or gallery — potholes, garbage heaps, or road cracks."
              delay={0}
            />
            <StepCard
              num={2}
              icon={Cpu}
              title="AI Analyzes"
              desc="CLAHE enhancement + YOLOv8 localizes ground-plane damage and auto-selects the category."
              delay={0.1}
            />
            <StepCard
              num={3}
              icon={CheckCircle2}
              title="Resolved"
              desc="Municipal officers resolve prioritized clusters and upload Before & After cleanup proof."
              delay={0.2}
            />
          </div>
        </div>
      </section>

      {/* ────── WARM CTA BANNER ────── */}
      <section className="py-14 sm:py-20">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 text-center">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.45 }}
            className="rounded-3xl bg-[#425C49] p-10 sm:p-14 shadow-xl border border-[#354C3B]"
          >
            <h2 className="text-2xl sm:text-3xl font-display font-extrabold text-[#FCFBF8] mb-3">
              Help Keep Your Neighbourhood Clean &amp; Safe
            </h2>
            <p className="text-[#D7E0D4] mb-8 max-w-lg mx-auto text-sm sm:text-base leading-relaxed">
              Every verified report earns Civic Points and automatically raises priority
              when multiple neighbours spot the same hazard.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Link
                to="/report"
                className="inline-flex items-center gap-2 rounded-full bg-[#E08355] hover:bg-[#CC6F42] px-8 py-3.5 text-sm font-bold text-white shadow-md transition-colors"
              >
                Report an Issue Now
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/track"
                className="inline-flex items-center gap-2 rounded-full bg-[#FCFBF8]/15 hover:bg-[#FCFBF8]/25 border border-[#FCFBF8]/30 px-7 py-3.5 text-sm font-semibold text-[#FCFBF8] transition-colors"
              >
                Track Existing ID
              </Link>
            </div>
          </motion.div>
        </div>
      </section>
    </>
  );
}
