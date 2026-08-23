import { useCPU } from "../emulator/useCPU";

const FLAG_DEFS = [
  { name: "CF", key: "CF" as const },
  { name: "ZF", key: "ZF" as const },
  { name: "SF", key: "SF" as const },
  { name: "OF", key: "OF" as const },
  { name: "PF", key: "PF" as const },
  { name: "AF", key: "AF" as const },
  { name: "IF", key: "IF" as const },
  { name: "DF", key: "DF" as const },
];

function FlagsList() {
  const { cpu } = useCPU();
  const flags = cpu.flags;

  return (
    <section
      className="h-auto w-full shrink-0 overflow-hidden rounded-md border p-3.5"
      style={{
        background: "var(--clr-surface)",
        borderColor: "var(--clr-border)",
      }}
      aria-label="CPU Flags"
    >
      <h2
        className="mb-2.5 text-[13px] font-semibold leading-[1.2]"
        style={{ color: "var(--clr-text)" }}
      >
        Flags:
      </h2>
      <table className="w-full table-fixed border-collapse">
        <thead>
          <tr>
            {FLAG_DEFS.map(({ name }) => (
              <th
                key={name}
                scope="col"
                className="border px-1.5 py-2 text-center text-[12px] font-semibold leading-[1.2]"
                style={{
                  fontFamily: "var(--font-mono)",
                  borderColor: "var(--clr-border-inner)",
                  color: "var(--clr-text-dim)",
                }}
              >
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            {FLAG_DEFS.map(({ name, key }) => {
              const val = flags[key] ? 1 : 0;
              return (
                <td
                  key={name}
                  className="border px-1.5 py-2 text-center text-[12px] font-medium leading-[1.2]"
                  style={{
                    fontFamily: "var(--font-mono)",
                    background: val
                      ? "var(--clr-reg-changed)"
                      : "var(--clr-reg-value-bg)",
                    borderColor: "var(--clr-border-inner)",
                    color: "var(--clr-text)",
                  }}
                >
                  {val}
                </td>
              );
            })}
          </tr>
        </tbody>
      </table>
    </section>
  );
}

export default FlagsList;
