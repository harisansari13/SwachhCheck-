function App() {
  return (
    <div className="min-h-screen bg-[#F7F9F4] text-[#143322] flex flex-col">
      <header className="bg-[#1B5E20] text-[#F7F9F4] px-6 py-4 shadow-sm">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <h1 className="text-xl font-bold tracking-tight">SwachhCheck</h1>
          <span className="text-xs uppercase tracking-wider bg-[#2E7D32] px-3 py-1 rounded-full">
            Clean City Portal
          </span>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-6 py-10">
        <section className="bg-white border border-[#DCE7D5] rounded-2xl p-8 shadow-sm">
          <h2 className="text-2xl font-semibold text-[#1B5E20] mb-2">
            AI-Verified Waste Reporting
          </h2>
          <p className="text-[#3C5A46] text-sm">
            Project structure initialized. Add components in{" "}
            <code className="bg-[#E8F5E9] px-1.5 py-0.5 rounded">src/components/</code>{" "}
            and views in{" "}
            <code className="bg-[#E8F5E9] px-1.5 py-0.5 rounded">src/pages/</code>.
          </p>
        </section>
      </main>
    </div>
  );
}

export default App;
