import { useEffect, useRef, useState } from "react";
import { useCPU } from "../emulator/useCPU";
import { CGA_COLORS, VGA_COLORS, type Screen } from "../emulator/Screen";
import { toGlyph } from "../emulator/cp437";

// ─── Rendering ───────────────────────────────────────────────────────────────

/** Offscreen canvas used to blit the mode-13h pixel buffer */
let gfxCanvas: HTMLCanvasElement | null = null;

function drawScreen(
  screen: Screen,
  canvas: HTMLCanvasElement | null,
  blinkOn = true,
): void {
  if (!canvas) return;

  // Logical resolution per mode (kept crisp via devicePixelRatio scaling)
  const logicalW = screen.isTextMode ? screen.cols * 8 : 320;
  const logicalH = screen.isTextMode ? screen.rows * 16 : 200;

  const dpr = window.devicePixelRatio || 1;
  const cssW = canvas.clientWidth || logicalW;
  const cssH = Math.round((cssW * logicalH) / logicalW);
  const backingW = Math.max(1, Math.round(cssW * dpr));
  const backingH = Math.max(1, Math.round(cssH * dpr));

  if (canvas.width !== backingW || canvas.height !== backingH) {
    canvas.width = backingW;
    canvas.height = backingH;
  }

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.imageSmoothingEnabled = false;
  ctx.setTransform(backingW / logicalW, 0, 0, backingH / logicalH, 0, 0);

  if (screen.isTextMode) {
    // Black backdrop
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, logicalW, logicalH);

    const cellW = 8;
    const cellH = 16;
    ctx.font = "13px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    for (let row = 0; row < screen.rows; row++) {
      for (let col = 0; col < screen.cols; col++) {
        const { charCode, attribute } = screen.getCell(row, col);
        const fg = attribute & 0x0f;
        const bg = (attribute >> 4) & 0x07; // bit 7 = blink (rendered as-is)

        const bgColor = CGA_COLORS[bg] ?? CGA_COLORS[0];
        if (bg !== 0) {
          ctx.fillStyle = `rgb(${bgColor[0]},${bgColor[1]},${bgColor[2]})`;
          ctx.fillRect(col * cellW, row * cellH, cellW, cellH);
        }

        const glyph = toGlyph(charCode);
        if (glyph !== " ") {
          const fgColor = CGA_COLORS[fg] ?? CGA_COLORS[7];
          ctx.fillStyle = `rgb(${fgColor[0]},${fgColor[1]},${fgColor[2]})`;
          ctx.fillText(
            glyph,
            col * cellW + cellW / 2,
            row * cellH + cellH / 2 + 1,
          );
        }
      }
    }

    // Hardware cursor on the active page (blinks when waiting for input).
    // Always rendered as an underscore at the bottom of the character cell.
    const cursor = screen.getCursorShape();
    if (cursor.visible && blinkOn) {
      const pos = screen.getCursorPos();
      const { attribute } = screen.getCell(pos.row, pos.col);
      const fg = attribute & 0x0f;
      const color = CGA_COLORS[fg] ?? CGA_COLORS[7];
      ctx.fillStyle = `rgb(${color[0]},${color[1]},${color[2]})`;
      ctx.fillRect(pos.col * cellW, pos.row * cellH + cellH - 2, cellW, 2);
    }
  } else {
    // Mode 13h: blit the pixel buffer through the VGA palette
    if (!gfxCanvas) {
      gfxCanvas = document.createElement("canvas");
      gfxCanvas.width = 320;
      gfxCanvas.height = 200;
    }
    const gctx = gfxCanvas.getContext("2d");
    if (!gctx) return;

    const image = gctx.createImageData(320, 200);
    const pixels = screen.getPixelBuffer();
    for (let i = 0; i < pixels.length; i++) {
      const color = VGA_COLORS[pixels[i] ?? 0] ?? [0, 0, 0];
      image.data[i * 4] = color[0];
      image.data[i * 4 + 1] = color[1];
      image.data[i * 4 + 2] = color[2];
      image.data[i * 4 + 3] = 255;
    }
    gctx.putImageData(image, 0, 0);
    ctx.drawImage(gfxCanvas, 0, 0);
  }
}

function modeLabel(screen: Screen): string {
  if (screen.isTextMode) {
    return `Mode ${screen.mode.toString(16).toUpperCase().padStart(2, "0")}h — ${screen.cols}×${screen.rows} Text`;
  }
  return "Mode 13h — 320×200 Graphics";
}

// ─── Component ───────────────────────────────────────────────────────────────

export default function EmulatorScreen() {
  const { cpu, tick } = useCPU();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const mobileInputRef = useRef<HTMLInputElement>(null);
  const [messagesOpen, setMessagesOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const [blinkOn, setBlinkOn] = useState(true);

  // Detect touch devices to decide whether to show the mobile input overlay
  const isTouchDevice = useRef(
    typeof window !== "undefined" &&
      ("ontouchstart" in window || navigator.maxTouchPoints > 0),
  ).current;

  // Keyboard capture while focused
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap || !focused) return;

    const onKeyDown = (event: KeyboardEvent): void => {
      if (cpu.pushKeyEvent(event.key)) {
        event.preventDefault();
      }
    };

    wrap.addEventListener("keydown", onKeyDown);
    return () => wrap.removeEventListener("keydown", onKeyDown);
  }, [cpu, focused]);

  // Mouse tracking mapped into the emulated video coordinate space
  const handleMouseMove = (event: React.MouseEvent<HTMLDivElement>): void => {
    const rect = event.currentTarget.getBoundingClientRect();
    const fx = (event.clientX - rect.left) / rect.width;
    const fy = (event.clientY - rect.top) / rect.height;
    const screen = cpu.screen;
    if (screen.isTextMode) {
      cpu.setMousePosition(fx * screen.cols * 8, fy * screen.rows * 16);
    } else {
      cpu.setMousePosition(fx * 320, fy * 200);
    }
  };

  // Blink the cursor while the emulator is waiting for a key
  useEffect(() => {
    if (!cpu.isWaitingForKey) {
      setBlinkOn(true);
      return;
    }
    const id = setInterval(() => {
      setBlinkOn((on) => !on);
    }, 500);
    return () => clearInterval(id);
  }, [cpu.isWaitingForKey]);

  // Redraw whenever the CPU notifies (step/run/compile/reset)
  useEffect(() => {
    drawScreen(cpu.screen, canvasRef.current, blinkOn);
  }, [cpu, tick, blinkOn]);

  // Redraw on container resize (responsive / mobile rotation)
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      drawScreen(cpu.screen, canvasRef.current, blinkOn);
    });
    observer.observe(wrap);
    return () => observer.disconnect();
  }, [cpu, blinkOn]);

  // Mobile keyboard handling
  const handleMobileInput = (event: React.FormEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const value = input.value;
    for (const ch of value) {
      if (ch === "\n") {
        cpu.pushKeyEvent("Enter");
      } else if (ch === "\b") {
        cpu.pushKeyEvent("Backspace");
      } else {
        cpu.pushKeyEvent(ch);
      }
    }
    input.value = "";
  };

  const handleMobileKeyDown = (
    event: React.KeyboardEvent<HTMLInputElement>,
  ) => {
    if (event.key === "Enter") {
      event.preventDefault();
      cpu.pushKeyEvent("Enter");
      event.currentTarget.value = "";
    } else if (event.key === "Backspace") {
      event.preventDefault();
      cpu.pushKeyEvent("Backspace");
      event.currentTarget.value = "";
    }
  };

  const handleScreenTap = () => {
    if (isTouchDevice) {
      mobileInputRef.current?.focus();
    }
  };

  const aspect = cpu.screen.isTextMode
    ? `${cpu.screen.cols * 8} / ${cpu.screen.rows * 16}`
    : "320 / 200";

  const errorCount = cpu.messages.filter((m) =>
    m.toLowerCase().includes("error"),
  ).length;

  return (
    <section
      className="flex min-h-0 shrink-0 flex-col overflow-hidden rounded-md border"
      style={{ borderColor: "var(--clr-border)" }}
      aria-label="Emulator Screen"
    >
      {/* ── Header ── */}
      <div
        className="flex shrink-0 items-center gap-2 border-b px-3 py-1.5"
        style={{
          background: "var(--clr-surface)",
          borderColor: "var(--clr-border)",
        }}
      >
        <h2
          className="text-[13px] font-semibold"
          style={{ color: "var(--clr-text)" }}
        >
          Emulator Screen
        </h2>
        <span
          className="rounded-full px-2 py-0.5 text-[10px] font-medium"
          style={{
            background: "rgba(59, 130, 246, 0.15)",
            color: "#60a5fa",
            fontFamily: "var(--font-mono)",
          }}
        >
          {modeLabel(cpu.screen)}
        </span>

        <div className="ml-auto flex items-center gap-1.5">
          {cpu.messages.length > 0 && (
            <button
              onClick={() => setMessagesOpen((open) => !open)}
              className="rounded px-1.5 py-0.5 text-[11px] transition-colors hover:bg-black/5"
              style={{
                color:
                  errorCount > 0 ? "var(--clr-error)" : "var(--clr-text-muted)",
                cursor: "pointer",
              }}
              title="Toggle messages"
            >
              ⚠ {cpu.messages.length}
            </button>
          )}
          <button
            onClick={() => cpu.screen.clear()}
            className="rounded px-1.5 py-0.5 text-[11px] transition-colors hover:bg-black/5"
            style={{ color: "var(--clr-text-muted)", cursor: "pointer" }}
            title="Clear screen"
            aria-label="Clear emulator screen"
          >
            Clear
          </button>
        </div>
      </div>

      {/* ── Screen canvas (aspect ratio preserved per video mode) ── */}
      <div
        ref={wrapRef}
        tabIndex={0}
        role="application"
        aria-label="Emulator screen — click here, then type to send keyboard input"
        className="relative w-full overflow-hidden bg-black outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
        style={{ aspectRatio: aspect }}
        onMouseMove={handleMouseMove}
        onMouseDown={(e) => cpu.setMouseButtons(e.button === 0, e.button === 2)}
        onMouseUp={(e) => cpu.setMouseButtons(false, e.button === 2)}
        onContextMenu={(e) => e.preventDefault()}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onClick={handleScreenTap}
      >
        <canvas
          ref={canvasRef}
          className="absolute inset-0 block h-full w-full"
          style={{ imageRendering: "pixelated" }}
          aria-label="8086 emulator video output"
        />
        {cpu.isWaitingForKey && (
          <div
            className="pointer-events-none absolute bottom-2 right-2 rounded px-2 py-1 text-[11px]"
            style={{
              background: "rgba(0,0,0,0.65)",
              color: "#fde047",
              fontFamily: "var(--font-mono)",
            }}
          >
            Press any key…
          </div>
        )}
        {!focused && !cpu.isWaitingForKey && (
          <div
            className="pointer-events-none absolute bottom-2 right-2 rounded px-2 py-1 text-[10px]"
            style={{
              background: "rgba(0,0,0,0.55)",
              color: "#9ca3af",
              fontFamily: "var(--font-mono)",
            }}
          >
            {isTouchDevice
              ? "Tap to open keyboard"
              : "Click to enable keyboard / mouse"}
          </div>
        )}
      </div>

      {/* ── Hidden input for mobile keyboard capture ── */}
      {isTouchDevice && (
        <input
          ref={mobileInputRef}
          type="text"
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          onInput={handleMobileInput}
          onKeyDown={handleMobileKeyDown}
          className="pointer-events-none absolute h-px w-px overflow-hidden p-0 opacity-0"
          style={{ position: "fixed", left: "-9999px", top: 0 }}
          aria-hidden="true"
          tabIndex={-1}
        />
      )}

      {/* ── Collapsible diagnostics strip ── */}
      {messagesOpen && (
        <div
          className="max-h-28 shrink-0 overflow-auto border-t px-2.5 py-1.5"
          style={{
            background: "var(--clr-surface-raised)",
            borderColor: "var(--clr-border)",
            fontFamily: "var(--font-mono)",
          }}
        >
          {cpu.messages.length === 0 ? (
            <p
              className="m-0 text-[11px] italic"
              style={{ color: "var(--clr-text-muted)" }}
            >
              No messages.
            </p>
          ) : (
            <ul className="m-0 list-none space-y-1 p-0">
              {cpu.messages.map((msg, idx) => (
                <li
                  key={idx}
                  className="rounded px-1.5 py-0.5 text-[11px]"
                  style={{
                    color: msg.toLowerCase().includes("error")
                      ? "var(--clr-error)"
                      : msg.toLowerCase().includes("successful")
                        ? "var(--clr-success)"
                        : "var(--clr-text)",
                    background: msg.toLowerCase().includes("error")
                      ? "var(--clr-error-bg)"
                      : msg.toLowerCase().includes("successful")
                        ? "var(--clr-success-bg)"
                        : "transparent",
                  }}
                >
                  {msg}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
