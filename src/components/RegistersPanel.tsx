import { useCPU } from "../emulator/useCPU";

// ─── Helpers ─────────────────────────────────────────────────────────────────
const toHex4 = (n: number) =>
  (n & 0xffff).toString(16).toUpperCase().padStart(4, "0");
const toHex2 = (n: number) =>
  (n & 0xff).toString(16).toUpperCase().padStart(2, "0");

// ─── Sub-components ───────────────────────────────────────────────────────────

/** Monospace badge for a 16-bit register value */
function RegVal16({
  value = 0,
  isModified = false,
}: {
  value?: number;
  isModified?: boolean;
}) {
  return (
    <span
      className="inline-flex items-center justify-center rounded border text-xs leading-none transition-colors duration-150"
      style={{
        fontFamily: "var(--font-mono)",
        background: isModified ? "#dbeafe" : "var(--clr-reg-value-bg)",
        borderColor: isModified ? "#60a5fa" : "var(--clr-border-inner)",
        color: isModified ? "#1e40af" : "var(--clr-text)",
        fontWeight: isModified ? "700" : "normal",
        minWidth: "3.4rem",
        padding: "3px 6px",
      }}
    >
      {toHex4(value)}
    </span>
  );
}

/** Register name label */
function RegName({ name }: { name: string }) {
  return (
    <span
      className="inline-block w-6 shrink-0 text-right text-[11px] font-bold"
      style={{ fontFamily: "var(--font-mono)", color: "var(--clr-text-dim)" }}
    >
      {name}
    </span>
  );
}

/** Section sub-heading */
function SectionLabel({ title }: { title: string }) {
  return (
    <p
      className="mb-1 mt-2.5 text-[10px] font-semibold uppercase tracking-wider first:mt-0"
      style={{ color: "var(--clr-text-muted)" }}
    >
      {title}
    </p>
  );
}

/** One 16-bit General Purpose register split into H (High) and L (Low) 8-bit bytes */
function GPSplitRow({
  name,
  value = 0,
  isHiModified = false,
  isLoModified = false,
}: {
  name: string;
  value?: number;
  isHiModified?: boolean;
  isLoModified?: boolean;
}) {
  const hi = (value >> 8) & 0xff;
  const lo = value & 0xff;

  return (
    <div className="flex items-center gap-2 py-0.5">
      <RegName name={name} />
      <div
        className="inline-flex items-center overflow-hidden rounded border text-xs leading-none shadow-xs transition-colors duration-150"
        style={{
          fontFamily: "var(--font-mono)",
          background: "var(--clr-reg-value-bg)",
          borderColor:
            isHiModified || isLoModified
              ? "#60a5fa"
              : "var(--clr-border-inner)",
        }}
      >
        <span
          className="w-7 py-1 text-center font-medium transition-colors duration-150"
          title={`${name}H (High Byte)`}
          style={{
            background: isHiModified ? "#dbeafe" : "transparent",
            color: isHiModified ? "#1e40af" : "var(--clr-text)",
            fontWeight: isHiModified ? "700" : "normal",
          }}
        >
          {toHex2(hi)}
        </span>
        <span
          className="h-3.5 w-px self-center"
          style={{ background: "var(--clr-border-inner)" }}
        />
        <span
          className="w-7 py-1 text-center font-medium transition-colors duration-150"
          title={`${name}L (Low Byte)`}
          style={{
            background: isLoModified ? "#dbeafe" : "transparent",
            color: isLoModified ? "#1e40af" : "var(--clr-text)",
            fontWeight: isLoModified ? "700" : "normal",
          }}
        >
          {toHex2(lo)}
        </span>
      </div>
    </div>
  );
}

/** Simple 16-bit register row */
function RegItem({
  name,
  value = 0,
  isModified = false,
}: {
  name: string;
  value?: number;
  isModified?: boolean;
}) {
  return (
    <div className="flex items-center gap-2 py-0.5">
      <RegName name={name} />
      <RegVal16 value={value} isModified={isModified} />
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────
export default function RegistersPanel() {
  const { cpu } = useCPU();
  const regs = cpu.registers;

  return (
    <section
      className="flex h-auto shrink-0 flex-col overflow-hidden rounded-md border"
      style={{
        background: "var(--clr-surface)",
        borderColor: "var(--clr-border)",
      }}
      aria-label="CPU Registers"
    >
      {/* Panel header */}
      <div
        className="shrink-0 border-b px-3 py-2"
        style={{ borderColor: "var(--clr-border)" }}
      >
        <h2
          className="text-[13px] font-semibold"
          style={{ color: "var(--clr-text)" }}
        >
          Registers
        </h2>
      </div>

      {/* Scrollable register content */}
      <div className="flex-1 overflow-y-auto px-3 py-2 text-xs">
        {/* Top 2-column section: General Purpose on left, Pointer & Index on right */}
        <div className="grid grid-cols-2 gap-x-3">
          {/* Left: General Purpose */}
          <div>
            <SectionLabel title="General" />

            {/* Column labels aligned directly above H and L byte boxes */}
            <div className="flex items-center gap-2 pb-0.5" aria-hidden="true">
              <span className="inline-block w-6 shrink-0" />
              <div className="inline-flex items-center border border-transparent px-px">
                <span
                  className="w-7 text-center text-[10px] font-bold"
                  style={{
                    fontFamily: "var(--font-mono)",
                    color: "var(--clr-text-muted)",
                  }}
                >
                  H
                </span>
                <span className="w-px" />
                <span
                  className="w-7 text-center text-[10px] font-bold"
                  style={{
                    fontFamily: "var(--font-mono)",
                    color: "var(--clr-text-muted)",
                  }}
                >
                  L
                </span>
              </div>
            </div>

            <div className="space-y-0.5">
              <GPSplitRow
                name="AX"
                value={regs.ax}
                isHiModified={
                  cpu.isRegisterModified("AH") || cpu.isRegisterModified("AX")
                }
                isLoModified={
                  cpu.isRegisterModified("AL") || cpu.isRegisterModified("AX")
                }
              />
              <GPSplitRow
                name="BX"
                value={regs.bx}
                isHiModified={
                  cpu.isRegisterModified("BH") || cpu.isRegisterModified("BX")
                }
                isLoModified={
                  cpu.isRegisterModified("BL") || cpu.isRegisterModified("BX")
                }
              />
              <GPSplitRow
                name="CX"
                value={regs.cx}
                isHiModified={
                  cpu.isRegisterModified("CH") || cpu.isRegisterModified("CX")
                }
                isLoModified={
                  cpu.isRegisterModified("CL") || cpu.isRegisterModified("CX")
                }
              />
              <GPSplitRow
                name="DX"
                value={regs.dx}
                isHiModified={
                  cpu.isRegisterModified("DH") || cpu.isRegisterModified("DX")
                }
                isLoModified={
                  cpu.isRegisterModified("DL") || cpu.isRegisterModified("DX")
                }
              />
            </div>
          </div>

          {/* Right: Pointer & Index (flushed at top) */}
          <div>
            <SectionLabel title="Pointer / Index" />

            {/* Spacer matching the H/L label row height so IP aligns with AX */}
            <div className="h-4.25 pb-0.5" aria-hidden="true" />

            <div className="space-y-0.5">
              <RegItem
                name="IP"
                value={regs.ip}
                isModified={cpu.isRegisterModified("IP")}
              />
              <RegItem
                name="SP"
                value={regs.sp}
                isModified={cpu.isRegisterModified("SP")}
              />
              <RegItem
                name="BP"
                value={regs.bp}
                isModified={cpu.isRegisterModified("BP")}
              />
              <RegItem
                name="SI"
                value={regs.si}
                isModified={cpu.isRegisterModified("SI")}
              />
              <RegItem
                name="DI"
                value={regs.di}
                isModified={cpu.isRegisterModified("DI")}
              />
            </div>
          </div>
        </div>

        {/* Bottom section: Segment registers */}
        <div
          className="mt-3 border-t pt-1"
          style={{ borderColor: "var(--clr-border-inner)" }}
        >
          <SectionLabel title="Segment" />
          <div className="grid grid-cols-2 gap-x-3 gap-y-0.5">
            <RegItem
              name="CS"
              value={regs.cs}
              isModified={cpu.isRegisterModified("CS")}
            />
            <RegItem
              name="DS"
              value={regs.ds}
              isModified={cpu.isRegisterModified("DS")}
            />
            <RegItem
              name="SS"
              value={regs.ss}
              isModified={cpu.isRegisterModified("SS")}
            />
            <RegItem
              name="ES"
              value={regs.es}
              isModified={cpu.isRegisterModified("ES")}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
