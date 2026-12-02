import { Link } from "react-router-dom";
import { Leaf } from "lucide-react";

export default function Footer() {
  return (
    <footer className="bg-[#849983] text-[#FCFBF8] border-t border-[#C5D0C2]/40">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FCFBF8]/20">
            <Leaf className="h-4 w-4 text-[#FCFBF8]" />
          </span>
          <span>
            <span className="font-display font-bold text-white">SwachhCheck</span>{" "}
            &copy; {new Date().getFullYear()} &mdash; Civic Vision &amp; Accountability
          </span>
        </div>

        <div className="flex items-center gap-5 text-xs font-medium text-[#FCFBF8]/90">
          <Link to="/" className="hover:text-white transition-colors">
            Home
          </Link>
          <Link to="/report" className="hover:text-white transition-colors">
            Report Issue
          </Link>
          <Link to="/track" className="hover:text-white transition-colors">
            Track Status
          </Link>
          <Link to="/admin" className="hover:text-white transition-colors">
            Admin Portal
          </Link>
        </div>
      </div>
    </footer>
  );
}
