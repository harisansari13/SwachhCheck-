import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowRight, Leaf, Menu, X } from "lucide-react";

const links = [
  { to: "/", label: "Home" },
  { to: "/report", label: "Report Issue" },
  { to: "/track", label: "Track" },
  { to: "/pay-tax", label: "Pay Tax" },
  { to: "/admin", label: "Admin" },
];

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();

  return (
    <header className="sticky top-0 z-50 bg-[#F5F3EE]/90 backdrop-blur-md border-b border-[#E6E2D8]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between gap-4">
          {/* Brand Emblem */}
          <Link to="/" className="flex items-center gap-2.5 group">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#D7E0D4] border border-[#C5D0C2] transition-transform group-hover:scale-105">
              <Leaf className="h-4 w-4 text-[#425C49]" />
            </span>
            <span className="font-display text-xl font-extrabold tracking-tight text-[#242723]">
              Swachh<span className="text-[#425C49]">Check</span>
            </span>
          </Link>

          {/* Centered Desktop Links */}
          <nav className="hidden md:flex items-center gap-1">
            {links.map((l) => {
              const active = pathname === l.to;
              return (
                <Link
                  key={l.to + l.label}
                  to={l.to}
                  className={`relative px-4 py-2 text-sm font-medium rounded-full transition-colors ${
                    active
                      ? "text-[#425C49] font-semibold"
                      : "text-[#5F645D] hover:text-[#242723]"
                  }`}
                >
                  {l.label}
                  {active && (
                    <motion.span
                      layoutId="nav-underline"
                      className="absolute inset-x-4 -bottom-px h-0.5 rounded-full bg-[#425C49]"
                    />
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Right Terracotta Pill CTA */}
          <div className="flex items-center gap-2">
            <Link
              to="/report"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-[#E08355] hover:bg-[#CC6F42] text-white px-5 py-2 text-xs font-semibold shadow-sm transition-colors"
            >
              Report Issue
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>

            {/* Mobile toggle */}
            <button
              onClick={() => setOpen(!open)}
              className="md:hidden p-2 rounded-full text-[#5F645D] hover:bg-[#D7E0D4]/60 transition-colors cursor-pointer"
              aria-label="Toggle menu"
            >
              {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile menu */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: "easeInOut" }}
            className="md:hidden overflow-hidden border-t border-[#E6E2D8] bg-[#FCFBF8]/95 backdrop-blur-md"
          >
            <nav className="flex flex-col px-4 py-3 gap-1">
              {links.map((l) => (
                <Link
                  key={l.to + l.label}
                  to={l.to}
                  onClick={() => setOpen(false)}
                  className={`px-4 py-2.5 rounded-2xl text-sm font-medium transition-colors ${
                    pathname === l.to
                      ? "bg-[#D7E0D4] text-[#242723] font-semibold"
                      : "text-[#5F645D] hover:bg-[#F5F3EE] hover:text-[#242723]"
                  }`}
                >
                  {l.label}
                </Link>
              ))}
              <Link
                to="/report"
                onClick={() => setOpen(false)}
                className="mt-2 inline-flex items-center justify-center gap-2 rounded-full bg-[#E08355] hover:bg-[#CC6F42] text-white px-5 py-2.5 text-sm font-semibold transition-colors"
              >
                Report Civic Issue
                <ArrowRight className="h-4 w-4" />
              </Link>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
