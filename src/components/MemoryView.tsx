import { useCPU } from "../emulator/useCPU";

// ─── Constants ────────────────────────────────────────────────────────────────
const BYTES_PER_ROW = 8;
const ROW_COUNT = 8; // display 8 rows of 8 bytes = 64 bytes view

// ─── Helpers ─────────────────────────────────────────────────────────────────
const toHex2 = (n: number) =>
  (n & 0xff).toString(16).toUpperCase().padStart(2, "0");
const toHex5 = (n: number) =>
  (n & 0xfffff).toString(16).toUpperCase().padStart(5, "0");
const isPrintable = (b: number) => b >= 32 && b < 127;

// ─── Component ────────────────────────────────────────────────────────────────
export default function MemoryView() {
  const { cpu } = useCPU();
  // Display segment:offset corresponding to DS (or CS:IP base)
  const baseAddr = (cpu.registers.ds << 4) & 0xfffff;

  const rows = Array.from({ length: ROW_COUNT }, (_, rowIdx) => {
    const addr = (baseAddr + rowIdx * BYTES_PER_ROW) & 0xfffff;
    const bytes = Array.from({ length: BYTES_PER_ROW }, (_, colIdx) =>
      cpu.memory.read8(addr + colIdx),
    );
    return { addr, bytes };
  });

  return (
    <section
      className="flex h-auto shrink-0 flex-col overflow-hidden rounded-md border"
      style={{
        background: "var(--clr-surface)",
        borderColor: "var(--clr-border)",
      }}
      aria-label="Memory View (1 MB)"
    >
      {/* ── Panel header ── */}
      <div
        className="flex shrink-0 items-center justify-between border-b px-3 py-2"
        style={{ borderColor: "var(--clr-border)" }}
      >
        <div className="flex items-center gap-2">
          <h2
            className="text-[13px] font-semibold"
            style={{ color: "var(--clr-text)" }}
          >
            Memory
          </h2>
          <span
            className="rounded px-1.5 py-0.2 text-[10px] font-medium"
            style={{
              background: "var(--clr-surface-raised)",
              color: "var(--clr-text-muted)",
              border: "1px solid var(--clr-border-inner)",
            }}
          >
            1 MB
          </span>
        </div>

        <span
          className="text-[10px]"
          style={{
            fontFamily: "var(--font-mono)",
            color: "var(--clr-text-muted)",
          }}
        >
          DS @ {toHex5(baseAddr)}h
        </span>
      </div>

      {/* ── Hex table (compact, fitted to width with no horizontal scroll) ── */}
      <div className="w-full overflow-hidden">
        <table
          className="w-full table-fixed border-collapse text-[11px]"
          style={{ fontFamily: "var(--font-mono)" }}
        >
          <thead>
            <tr style={{ background: "var(--clr-surface)" }}>
              {/* 5-digit hex Address header */}
              <th
                className="w-10.5 border-b border-r py-1 text-center text-[10px] font-semibold"
                style={{
                  borderColor: "var(--clr-border-inner)",
                  color: "var(--clr-text-muted)",
                }}
              >
                Addr
              </th>

              {/* Offset headers: +0 … +7 */}
              {Array.from({ length: BYTES_PER_ROW }, (_, i) => (
                <th
                  key={i}
                  className="border-b py-1 text-center text-[10px] font-semibold"
                  style={{
                    borderColor: "var(--clr-border-inner)",
                    color: "var(--clr-accent)",
                  }}
                >
                  +{i.toString(16).toUpperCase()}
                </th>
              ))}

              {/* ASCII header */}
              <th
                className="w-12 border-b border-l py-1 text-center text-[10px] font-semibold"
                style={{
                  borderColor: "var(--clr-border-inner)",
                  color: "var(--clr-text-muted)",
                }}
              >
                ASCII
              </th>
            </tr>
          </thead>

          <tbody>
            {rows.map(({ addr, bytes }) => (
              <tr key={addr} className="transition-colors hover:bg-black/4">
                {/* 5-digit Row address */}
                <td
                  className="border-b border-r py-0.5 text-center text-[10px]"
                  style={{
                    borderColor: "var(--clr-border-inner)",
                    color: "var(--clr-text-muted)",
                  }}
                >
                  {toHex5(addr)}
                </td>

                {/* Hex bytes */}
                {bytes.map((byte, colIdx) => (
                  <td
                    key={colIdx}
                    className="border-b py-0.5 text-center text-[11px]"
                    style={{
                      borderColor: "var(--clr-border-inner)",
                      color:
                        byte === 0
                          ? "var(--clr-text-muted)"
                          : "var(--clr-text)",
                    }}
                  >
                    {toHex2(byte)}
                  </td>
                ))}

                {/* ASCII representation */}
                <td
                  className="border-b border-l py-0.5 text-center text-[10px] tracking-tighter"
                  style={{
                    borderColor: "var(--clr-border-inner)",
                    color: "var(--clr-text-dim)",
                  }}
                >
                  {bytes
                    .map((b) => (isPrintable(b) ? String.fromCharCode(b) : "."))
                    .join("")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
