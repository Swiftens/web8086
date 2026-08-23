import { describe, it, expect } from "vitest";
import { makeCPU } from "./helpers";
import type { CPU } from "../CPU";
// Vite ?raw import keeps the fixture exactly as authored
import SOURCE from "./fixtures/portfolio.asm?raw";

/** Step while cond holds (bounded) */
function stepWhile(cpu: CPU, cond: () => boolean, max = 500_000): void {
  let i = 0;
  while (cond() && i < max) {
    cpu.step();
    i++;
  }
}

function typeText(cpu: CPU, text: string): void {
  for (const ch of text) {
    cpu.injectKey(0, ch.charCodeAt(0));
    // Process until the program waits for the next key
    stepWhile(
      cpu,
      () =>
        !cpu.isWaitingForKey &&
        cpu.status !== "halted" &&
        cpu.status !== "error",
    );
  }
}

describe("Portfolio program (real-world regression)", () => {
  it("compiles without errors", () => {
    const cpu = makeCPU();
    const ok = cpu.compile(SOURCE);
    if (!ok) {
      throw new Error("Compile failed: " + cpu.messages.join(" | "));
    }
    expect(ok).toBe(true);
    expect(cpu.messages.join(" ")).toMatch(/successful/i);
  });

  it("shows the password prompt, accepts COMPUTER, and reaches the cover page", () => {
    const cpu = makeCPU();
    expect(cpu.compile(SOURCE)).toBe(true);

    // Run until the silent password input waits for the first key
    stepWhile(cpu, () => !cpu.isWaitingForKey && cpu.status !== "error");
    expect(cpu.status).not.toBe("error");
    expect(cpu.screen.getText()).toContain("Enter Password:");

    // Type the correct password: COMPUTER
    typeText(cpu, "COMPUTER");

    // Comparison succeeds -> "Password Accepted!" is displayed, then the
    // any-key prompt waits again
    expect(cpu.status).not.toBe("error");
    expect(cpu.screen.getText()).toContain("Password Accepted!");

    // Press any key -> cover page
    cpu.injectKey(0, 0x20);
    stepWhile(cpu, () => !cpu.isWaitingForKey && cpu.status !== "error");
    const cover = cpu.screen.getText();
    expect(cover).toContain("CITY COLLEGE OF ANGELES");
    expect(cover).toContain("BACHELOR OF SCIENCE IN COMPUTER SCIENCE");
    expect(cover).toContain("Cabrera, Ron Vincent C.");

    // Press any key -> main menu
    cpu.injectKey(0, 0x20);
    stepWhile(cpu, () => !cpu.isWaitingForKey && cpu.status !== "error");
    const menu = cpu.screen.getText();
    expect(menu).toContain("Main Menu");
    expect(menu).toContain("[1] Input a Character, Consonant or Vowel?");
    expect(menu).toContain("[x] Close the program");

    // Choose option 1 and answer the vowel prompt
    cpu.injectKey(0, 0x31); // '1'
    stepWhile(cpu, () => !cpu.isWaitingForKey && cpu.status !== "error");
    cpu.injectKey(0, 0x61); // 'a' -> vowel
    stepWhile(cpu, () => !cpu.isWaitingForKey && cpu.status !== "error");
    expect(cpu.screen.getText()).toContain("That is a vowel!");
  });

  it("rejects a wrong password", () => {
    const cpu = makeCPU();
    expect(cpu.compile(SOURCE)).toBe(true);

    stepWhile(cpu, () => !cpu.isWaitingForKey && cpu.status !== "error");
    typeText(cpu, "WRONGPAS");

    stepWhile(cpu, () => !cpu.isWaitingForKey && cpu.status !== "error");
    expect(cpu.screen.getText()).toContain("Password Denied!");
  });
});
