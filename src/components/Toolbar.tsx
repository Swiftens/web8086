import { useRef, useState } from "react";
import { useCPU } from "../emulator/useCPU";

interface ToolbarProps {
  code: string;
  onImport: (code: string) => void;
}

const STEP_DELAYS = [0, 1, 100, 200, 300, 400];

export default function Toolbar({ code, onImport }: ToolbarProps) {
  const { cpu } = useCPU();
  const [speedIndex, setSpeedIndex] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isRunning = cpu.status === "running";
  const isReady = cpu.status === "ready";

  const handleCompile = () => {
    cpu.compile(code);
  };

  const handleStep = () => {
    cpu.step();
  };

  const handleRun = () => {
    cpu.run(STEP_DELAYS[speedIndex]);
  };

  const handleStop = () => {
    cpu.stop();
  };

  const handleReset = () => {
    cpu.reset();
  };

  const handleExport = () => {
    const blob = new Blob([code], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "program.asm";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleImportClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === "string" ? reader.result : "";
      onImport(content);
    };
    reader.readAsText(file);

    // Reset input so selecting the same file again re-triggers the change event
    event.target.value = "";
  };

  const getStatusBadge = () => {
    switch (cpu.status) {
      case "running":
        return {
          text: "Running",
          bg: "rgba(34, 197, 94, 0.2)",
          color: "#4ade80",
        };
      case "ready":
        return {
          text: "Ready",
          bg: "rgba(59, 130, 246, 0.2)",
          color: "#60a5fa",
        };
      case "halted":
        return {
          text: "Halted",
          bg: "rgba(168, 85, 247, 0.2)",
          color: "#c084fc",
        };
      case "error":
        return {
          text: "Error",
          bg: "rgba(239, 68, 68, 0.2)",
          color: "#f87171",
        };
      default:
        return { text: "Idle", bg: "rgba(255, 255, 255, 0.12)", color: "#aaa" };
    }
  };

  const badge = getStatusBadge();

  return (
    <header
      className="grid grid-cols-2 items-center gap-3 px-4 py-2 sm:flex sm:flex-row sm:items-center sm:gap-3"
      style={{
        background: "var(--clr-toolbar-bg)",
        borderBottom: "1px solid var(--clr-toolbar-border)",
        color: "var(--clr-toolbar-fg)",
      }}
    >
      {/* ── App branding (col 1, row 1) ── */}
      <div className="flex items-center gap-2 select-none">
        <img
          src="/favicon.svg"
          alt="web8086 logo"
          className="h-6 w-6"
          aria-hidden="true"
        />
        <span className="text-sm font-bold tracking-widest text-blue-300">
          Web8086
        </span>
      </div>

      {/* ── Action buttons (col 2, row 1) ── */}
      <div
        className="grid grid-cols-2 gap-1 sm:flex sm:flex-wrap sm:items-center sm:gap-1"
        role="toolbar"
        aria-label="Emulator controls"
      >
        <button
          onClick={handleCompile}
          className="flex cursor-pointer items-center justify-center gap-1.5 rounded px-2 py-1 text-xs font-semibold text-white transition-opacity hover:opacity-85 sm:justify-start sm:px-3"
          style={{ background: "var(--clr-btn-compile)" }}
          title="Compile Assembly"
        >
          <span>⚙</span>
          <span className="hidden sm:inline">Compile</span>
        </button>

        <button
          onClick={handleStep}
          disabled={!isReady && !isRunning}
          className="flex cursor-pointer items-center justify-center gap-1.5 rounded px-2 py-1 text-xs font-semibold text-white transition-opacity hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-40 sm:justify-start sm:px-3"
          style={{ background: "var(--clr-btn-step)" }}
          title="Single Step"
        >
          <span>⏭</span>
          <span className="hidden sm:inline">Step</span>
        </button>

        <button
          onClick={handleRun}
          disabled={isRunning || (!isReady && cpu.status !== "halted")}
          className="flex cursor-pointer items-center justify-center gap-1.5 rounded px-2 py-1 text-xs font-semibold text-white transition-opacity hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-40 sm:justify-start sm:px-3"
          style={{ background: "var(--clr-btn-run)" }}
          title="Run Program"
        >
          <span>▶</span>
          <span className="hidden sm:inline">Run</span>
        </button>

        <button
          onClick={handleStop}
          disabled={!isRunning}
          className="flex cursor-pointer items-center justify-center gap-1.5 rounded px-2 py-1 text-xs font-semibold text-white transition-opacity hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-40 sm:justify-start sm:px-3"
          style={{ background: "var(--clr-btn-stop)" }}
          title="Stop Execution"
        >
          <span>⏹</span>
          <span className="hidden sm:inline">Stop</span>
        </button>

        <button
          onClick={handleReset}
          className="flex cursor-pointer items-center justify-center gap-1.5 rounded px-2 py-1 text-xs font-semibold text-white transition-opacity hover:opacity-85 sm:justify-start sm:px-3"
          style={{ background: "var(--clr-btn-reset)" }}
          title="Reset CPU"
        >
          <span>↺</span>
          <span className="hidden sm:inline">Reset</span>
        </button>

        <button
          onClick={handleImportClick}
          className="flex cursor-pointer items-center justify-center gap-1.5 rounded px-2 py-1 text-xs font-semibold text-white transition-opacity hover:opacity-85 sm:justify-start sm:px-3"
          style={{ background: "var(--clr-accent)" }}
          title="Import code from .asm file"
        >
          <span>📂</span>
          <span className="hidden sm:inline">Import</span>
        </button>

        <button
          onClick={handleExport}
          className="flex cursor-pointer items-center justify-center gap-1.5 rounded px-2 py-1 text-xs font-semibold text-white transition-opacity hover:opacity-85 sm:justify-start sm:px-3"
          style={{ background: "var(--clr-accent)" }}
          title="Export code as .asm file"
        >
          <span>💾</span>
          <span className="hidden sm:inline">Export</span>
        </button>

        {/* Hidden file input for importing .asm files */}
        <input
          ref={fileInputRef}
          type="file"
          accept=".asm,.s,.txt,text/plain"
          onChange={handleFileChange}
          className="hidden"
          aria-hidden="true"
          tabIndex={-1}
        />
      </div>

      {/* ── Speed slider (row 2, spans both columns) ── */}
      <div
        className="col-span-2 flex items-center gap-1.5 text-xs sm:flex-none sm:items-center sm:gap-1.5"
        aria-label="Execution speed"
      >
        <span
          className="hidden opacity-70 sm:inline"
          style={{ color: "var(--clr-toolbar-fg)" }}
        >
          Speed:
        </span>
        <input
          type="range"
          min={0}
          max={STEP_DELAYS.length - 1}
          step={1}
          value={speedIndex}
          onChange={(e) => {
            const idx = Number(e.target.value);
            setSpeedIndex(idx);
            cpu.setStepDelay(STEP_DELAYS[idx]);
          }}
          className="h-1.5 w-full flex-1 cursor-pointer accent-blue-400 sm:w-24 sm:flex-none"
          aria-label="Speed"
        />
        <span
          className="w-10 text-center font-mono text-xs"
          style={{
            color: "var(--clr-toolbar-fg)",
            fontFamily: "var(--font-mono)",
          }}
        >
          {STEP_DELAYS[speedIndex]}ms
        </span>
      </div>

      {/* ── Status (row 3, spans both columns) ── */}
      <div className="col-span-2 flex items-center gap-2 sm:ml-auto sm:flex-none">
        {cpu.cycleCount > 0 && (
          <span
            className="text-[11px] opacity-70"
            style={{ fontFamily: "var(--font-mono)" }}
          >
            Cycles: {cpu.cycleCount}
          </span>
        )}
        <span
          className="rounded-full px-2.5 py-0.5 text-xs font-medium"
          style={{ background: badge.bg, color: badge.color }}
        >
          {badge.text}
        </span>
      </div>
    </header>
  );
}
