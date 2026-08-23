import { useEffect, useState } from "react";
import { cpuInstance, type CPU } from "./CPU";

/**
 * React hook that binds the singleton CPU to the component tree.
 *
 * Returns the CPU instance plus a `tick` counter that increments on every
 * CPU notification (step / run / compile / reset / interrupt). Components that
 * need to react to CPU state changes — especially those that draw on a canvas
 * via `useEffect` — should include `tick` in their effect dependency arrays so
 * the effect re-runs whenever the CPU mutates.
 */
export function useCPU(): { cpu: CPU; tick: number } {
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const unsubscribe = cpuInstance.subscribe(() => {
      setTick((prev) => prev + 1);
    });
    return unsubscribe;
  }, []);

  return { cpu: cpuInstance, tick };
}
