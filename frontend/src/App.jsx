import { Routes, Route } from "react-router-dom";
import { ToastProvider } from "./components/ToastProvider";
import Navbar from "./components/Navbar";
import Footer from "./components/Footer";
import Landing from "./pages/Landing";
import Report from "./pages/Report";
import Track from "./pages/Track";
import PayTax from "./pages/PayTax";
import Admin from "./pages/Admin";

export default function App() {
  return (
    <ToastProvider>
      <div className="min-h-screen flex flex-col bg-[#F5F3EE] text-[#242723]">
        <Navbar />
        <main className="flex-1">
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/report" element={<Report />} />
            <Route path="/track" element={<Track />} />
            <Route path="/pay-tax" element={<PayTax />} />
            <Route path="/admin" element={<Admin />} />
          </Routes>
        </main>
        <Footer />
      </div>
    </ToastProvider>
  );
}
