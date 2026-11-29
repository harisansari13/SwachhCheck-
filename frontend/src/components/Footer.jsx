import { Shield } from "lucide-react";

export default function Footer() {
  return (
    <footer className="border-t border-swachh-border bg-swachh-bg">
      <div className="mx-auto max-w-7xl px-4 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-swachh-body">
        <div className="flex items-center gap-2">
          <Shield className="h-4 w-4 text-swachh-primary" />
          <span>
            <span className="font-semibold text-swachh-heading">SwachhCheck</span>{" "}
            &copy; {new Date().getFullYear()} &mdash; AI-Powered Civic Reporting
          </span>
        </div>
        <p className="text-xs text-swachh-body/60">
          Building cleaner, safer cities with AI.
        </p>
      </div>
    </footer>
  );
}
