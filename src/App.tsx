import { useState } from "react";
import Toolbar from "./components/Toolbar";
import TextEditor from "./components/TextEditor";
import RegistersPanel from "./components/RegistersPanel";
import FlagsList from "./components/FlagsList";
import MemoryView from "./components/MemoryView";
import EmulatorScreen from "./components/EmulatorScreen";
import { SAMPLE_PROGRAM } from "./utils/sampleProgram";

function App() {
  const [code, setCode] = useState(SAMPLE_PROGRAM);

  return (
    // Root flex column — fixed to viewport height; inner panels scroll independently
    <div
      className="flex h-screen flex-col overflow-hidden"
      style={{ background: "var(--clr-bg)" }}
    >
      {/* ── Top toolbar ── */}
      <Toolbar code={code} onImport={setCode} />

      {/* ── Main layout ── */}
      <div
        className="flex-1 min-h-0 overflow-hidden grid grid-cols-1 gap-3 p-3
                    lg:grid-cols-[1fr_580px] lg:grid-rows-1"
      >
        {/* ── Left column: Code Editor ── */}
        <section className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden">
          <TextEditor code={code} onChange={setCode} />
        </section>

        {/* ── Right side container: Output (top), Registers & Memory (middle), Flags (bottom) ── */}
        <aside className="flex h-full min-h-0 min-w-0 flex-col gap-3 overflow-y-auto">
          {/* 1. Emulator screen — above registers & memory, spans full width of both columns */}
          <EmulatorScreen />

          {/* 2. Middle: Registers (col 1) & Memory (col 2) — taking only necessary height */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <RegistersPanel />
            <MemoryView />
          </div>

          {/* 3. Flags — below registers & memory, spans full width across both columns */}
          <FlagsList />
        </aside>
      </div>
    </div>
  );
}

export default App;
