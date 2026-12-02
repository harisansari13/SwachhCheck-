import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Camera,
  Cpu,
  CheckCircle2,
  ArrowRight,
  BarChart3,
  MapPin,
  Clock,
  ShieldCheck,
  Gauge,
} from "lucide-react";
import { fetchAnalyticsSummary } from "../services/api";

/* ───────── Animated counter hook ───────── */
function useCounter(target, duration = 1400) {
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

/* ───────── Stat card ───────── */
function StatCard({ icon: Icon, label, value }) {
  const display = useCounter(value);
  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.5 }}
      className="bg-white rounded-2xl border border-swachh-border p-6 shadow-sm hover:shadow-md transition-shadow"
    >
      <div className="flex items-center gap-3 mb-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-swachh-accent">
          <Icon className="h-5 w-5 text-swachh-primary" />
        </div>
        <span className="text-sm font-medium text-swachh-body">{label}</span>
      </div>
      <p className="text-3xl font-display font-extrabold text-swachh-heading">
        {display.toLocaleString()}
      </p>
    </motion.div>
  );
}

/* ───────── Step card ───────── */
function StepCard({ num, icon: Icon, title, desc, delay }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 32 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.5, delay }}
      className="relative bg-white rounded-2xl border border-swachh-border p-7 shadow-sm hover:shadow-md transition-shadow text-center"
    >
      <div className="absolute -top-4 left-1/2 -translate-x-1/2 flex h-8 w-8 items-center justify-center rounded-full bg-swachh-primary text-white text-xs font-bold shadow-md">
        {num}
      </div>
      <div className="mt-2 mb-4 flex justify-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-swachh-accent">
          <Icon className="h-7 w-7 text-swachh-primary" />
        </div>
      </div>
      <h3 className="text-lg font-display font-bold text-swachh-heading mb-2">
        {title}
      </h3>
      <p className="text-sm text-swachh-body leading-relaxed">{desc}</p>
    </motion.div>
  );
}

/* ═════════ LANDING PAGE ═════════ */
export default function Landing() {
  const [summary, setSummary] = useState({
    total_complaints: 0,
    resolved: 0,
    pending: 0,
    resolved_rate: 0,
    avg_resolution_hours: 0,
    ward_distribution: [],
  });

  useEffect(() => {
    fetchAnalyticsSummary()
      .then((data) => setSummary(data))
      .catch(() => {});
  }, []);

  const totalCount = useCounter(summary.total_complaints || 0);
  const resolvedCount = useCounter(summary.resolved || 0);
  const activeWards = summary.ward_distribution?.length || 0;
  const avgSpeedLabel =
    summary.avg_resolution_hours > 0
      ? `${summary.avg_resolution_hours} hrs`
      : "—";

  return (
    <>
      {/* ────── HERO ────── */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute -top-40 -right-40 h-[500px] w-[500px] rounded-full bg-swachh-accent/60 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-40 -left-40 h-[400px] w-[400px] rounded-full bg-swachh-accent/40 blur-3xl" />

        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-20 pb-16 sm:pt-28 sm:pb-20 lg:pt-32 lg:pb-24 text-center">
          <motion.h1
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="text-4xl sm:text-5xl lg:text-6xl font-display font-extrabold tracking-tight text-swachh-heading"
          >
            Report. Detect.{" "}
            <span className="bg-gradient-to-r from-swachh-primary to-emerald-500 bg-clip-text text-transparent">
              Resolve.
            </span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.15 }}
            className="mt-5 mx-auto max-w-2xl text-lg sm:text-xl text-swachh-body leading-relaxed"
          >
            AI-powered civic damage detection helping cities stay clean and safe.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.3 }}
            className="mt-9 flex flex-wrap items-center justify-center gap-4"
          >
            <Link
              to="/report"
              className="inline-flex items-center gap-2 rounded-xl bg-swachh-primary px-7 py-3.5 text-sm font-semibold text-white shadow-lg shadow-swachh-primary/20 hover:bg-swachh-primary-hover transition-colors"
            >
              Report Civic Issue
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/admin"
              className="inline-flex items-center gap-2 rounded-xl border border-swachh-border bg-white px-7 py-3.5 text-sm font-semibold text-swachh-heading hover:bg-swachh-accent transition-colors"
            >
              Admin Command Center
            </Link>
          </motion.div>

          {/* ────── 3-METRIC PUBLIC TRANSPARENCY BAR ────── */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.4 }}
            className="mt-14 mx-auto max-w-4xl rounded-2xl bg-white/95 backdrop-blur-md border border-swachh-border shadow-md px-6 py-5"
          >
            <div className="flex items-center justify-center gap-2 text-[11px] font-bold uppercase tracking-wider text-swachh-primary mb-4">
              <span className="h-2 w-2 rounded-full bg-swachh-primary animate-pulse" />
              Live Municipal Accountability
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-swachh-border">
              <div className="py-2 sm:py-0 sm:px-6 flex flex-col items-center">
                <span className="text-xs font-medium text-swachh-body flex items-center gap-1.5">
                  <BarChart3 className="h-3.5 w-3.5 text-swachh-primary" />
                  Total Issues Reported
                </span>
                <span className="mt-1 text-2xl sm:text-3xl font-display font-extrabold text-swachh-heading">
                  {totalCount.toLocaleString()}
                </span>
              </div>

              <div className="py-3 sm:py-0 sm:px-6 flex flex-col items-center">
                <span className="text-xs font-medium text-swachh-body flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-swachh-primary" />
                  Issues Resolved
                </span>
                <span className="mt-1 text-2xl sm:text-3xl font-display font-extrabold text-swachh-primary">
                  {resolvedCount.toLocaleString()}
                  <span className="ml-1.5 text-xs font-semibold text-swachh-body">
                    ({summary.resolved_rate ?? 0}%)
                  </span>
                </span>
              </div>

              <div className="pt-3 sm:pt-0 sm:px-6 flex flex-col items-center">
                <span className="text-xs font-medium text-swachh-body flex items-center gap-1.5">
                  <Gauge className="h-3.5 w-3.5 text-swachh-primary" />
                  Avg Resolution Speed
                </span>
                <span className="mt-1 text-2xl sm:text-3xl font-display font-extrabold text-swachh-heading">
                  {avgSpeedLabel}
                </span>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* ────── HOW IT WORKS ────── */}
      <section className="py-20 sm:py-28">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-14">
            <h2 className="text-3xl sm:text-4xl font-display font-extrabold text-swachh-heading">
              How It Works
            </h2>
            <p className="mt-3 text-swachh-body">
              Three simple steps to a cleaner city.
            </p>
          </div>

          <div className="grid gap-10 sm:grid-cols-3">
            <StepCard
              num={1}
              icon={Camera}
              title="Capture"
              desc="Take a photo of the civic issue — pothole, garbage, broken drain, or more."
              delay={0}
            />
            <StepCard
              num={2}
              icon={Cpu}
              title="AI Analyzes"
              desc="Our YOLOv8 model detects & classifies the damage in real time."
              delay={0.12}
            />
            <StepCard
              num={3}
              icon={CheckCircle2}
              title="Resolved"
              desc="The civic body takes action on verified reports and resolves the issue."
              delay={0.24}
            />
          </div>
        </div>
      </section>

      {/* ────── LIVE IMPACT METRICS ────── */}
      <section className="py-20 sm:py-28 bg-white border-y border-swachh-border">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-14">
            <h2 className="text-3xl sm:text-4xl font-display font-extrabold text-swachh-heading">
              Live Impact Metrics
            </h2>
            <p className="mt-3 text-swachh-body">
              Real-time statistics from civic reports across the city.
            </p>
          </div>

          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              icon={BarChart3}
              label="Total Issues Reported"
              value={summary.total_complaints}
            />
            <StatCard
              icon={ShieldCheck}
              label="Issues Resolved"
              value={summary.resolved}
            />
            <StatCard
              icon={MapPin}
              label="Active Wards"
              value={activeWards}
            />
            <StatCard
              icon={Clock}
              label="Pending Issues"
              value={summary.pending}
            />
          </div>
        </div>
      </section>

      {/* ────── CTA BANNER ────── */}
      <section className="py-20 sm:py-28">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
            className="rounded-3xl bg-gradient-to-br from-swachh-primary to-emerald-600 p-12 sm:p-16 shadow-xl"
          >
            <h2 className="text-2xl sm:text-3xl font-display font-extrabold text-white mb-4">
              Join the Movement for Cleaner Cities
            </h2>
            <p className="text-emerald-100 mb-8 max-w-lg mx-auto leading-relaxed">
              Every report matters. Help us identify civic issues faster and
              build a better community for everyone.
            </p>
            <Link
              to="/report"
              className="inline-flex items-center gap-2 rounded-xl bg-white px-8 py-3.5 text-sm font-bold text-swachh-primary shadow-lg hover:bg-swachh-bg transition-colors"
            >
              Report an Issue
              <ArrowRight className="h-4 w-4" />
            </Link>
          </motion.div>
        </div>
      </section>
    </>
  );
}
