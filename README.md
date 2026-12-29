# web8086

A browser-based **Intel 8086 Assembly Emulator / Learning IDE** built with React 19, TypeScript, Vite, and Tailwind CSS v4 created with Claude Code

Write 8086 assembly in the editor, compile it, then step through or run it while watching registers, flags, memory, and console output update live — a mini emu8086-style tool for learning x86 assembly fundamentals.

## Getting Started

```bash
pnpm install
pnpm dev        # start the dev server
pnpm test       # run the emulator test suite (vitest)
pnpm build      # type-check + production build
pnpm lint       # eslint
```

## Features

- **Code editor** with syntax highlighting, line numbers, Tab support, and a yellow highlight bar that follows the currently executing instruction (with auto-scroll during run/step).
- **Toolbar** with Compile / Step / Run / Stop / Reset controls, an execution-speed slider (1–10), cycle counter, and status badge (Idle / Ready / Running / Halted / Error).
- **Emulator screen** — a BIOS-style video display (replaces the old output console): starts black in **video mode 03h (80×25 text, 16 colors)**, renders characters with per-cell color attributes, hardware cursor, window scrolling, and **mode 13h graphics (320×200, 256 colors)**. The canvas preserves each mode's aspect ratio on desktop and mobile.
- **Live panels**: registers (with H/L byte splits and change highlighting), flags, and memory hex view; diagnostics appear as a collapsible strip under the screen.
- **BIOS video services (INT 10h)**: AH=00h set mode (00h/03h/13h), 01h cursor shape, 02h/03h cursor position get/set, 05h page select, 06h/07h scroll window, 08h read char+attr, 09h/0Ah write char (+attr) ×CX, 0Ch/0Dh pixel write/read, 0Eh teletype, 13h write string, AX=1003h blink toggle. **INT 11h** equipment word, **INT 12h** memory size.
- **DOS services (INT 21h)**: console output (02h/06h/09h) onto the emulator screen; **keyboard input** (01h echo, 07h/08h raw, 0Ah buffered line input, 0Bh status, 0Ch flush+dispatch) — click the screen and type; **file system** (39h/3Ah/3Bh/3Ch/3Dh/3Eh/3Fh/40h/41h/42h/47h/56h) on in-memory virtual A:/B:/C: drives with 8.3 names; drives (0Eh/19h); interrupt vectors (25h/35h); date/time (2Ah/2Ch); exit (4Ch).
- **Other BIOS/OS services**: **INT 13h** disk reset/read/write on four virtual 1.44 MB floppies, **INT 15h/86h** timed wait (paced by the run loop), **INT 16h** keyboard (blocking read + status peek), **INT 19h** reboot-stop, **INT 1Ah** clock ticks, **INT 20h** exit, **INT 33h** mouse (init/show/hide/position+buttons — move the cursor over the screen).
- Blocking input functions suspend execution with a "Press any key…" prompt and resume when a key is typed into the screen.

## Supported Instruction Set

Complete 8086 instruction set per the [EE2220 reference](https://www.eng.auburn.edu/~sylee/ee2220/8086_instruction_set.html):

| Category          | Instructions                                                                                                                                   |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Data transfer     | MOV, XCHG, LEA, LDS, LES, XLATB, IN, OUT, CBW, CWD                                                                                             |
| Stack             | PUSH, POP, PUSHA, POPA, PUSHF, POPF                                                                                                            |
| Flag ops          | LAHF, SAHF, CLC, STC, CMC, CLD, STD, CLI, STI                                                                                                  |
| Arithmetic        | ADD, ADC, SUB, SBB, CMP, INC, DEC, NEG, MUL, IMUL, DIV, IDIV                                                                                   |
| BCD/ASCII adjust  | AAA, AAD, AAM, AAS, DAA, DAS                                                                                                                   |
| Logic             | AND, OR, XOR, NOT, TEST                                                                                                                        |
| Shifts/Rotates    | SHL/SAL, SHR, SAR, ROL, ROR, RCL, RCR (count = 1 or CL)                                                                                        |
| Conditional jumps | JA, JAE, JB, JBE, JC, JE, JG, JGE, JL, JLE, JNA, JNAE, JNB, JNBE, JNC, JNE, JNG, JNGE, JNL, JNLE, JNO, JNP, JNS, JNZ, JO, JP, JPE, JPO, JS, JZ |
| Loops             | JCXZ, LOOP, LOOPE, LOOPZ, LOOPNE, LOOPNZ                                                                                                       |
| Procedures        | CALL, RET [n], RETF, INT n, INTO, IRET                                                                                                         |
| String ops        | MOVSB/W, CMPSB/W, LODSB/W, SCASB/W, STOSB/W (+ REP/REPE/REPZ/REPNE/REPNZ prefixes)                                                             |
| Other             | HLT, NOP                                                                                                                                       |

### Assembler directives

emu8086/MASM-style structural directives are supported:

- **`.MODEL SMALL|TINY|MEDIUM|COMPACT|LARGE|HUGE|FLAT`** — memory model declaration (informational in the flat emulator).
- **`.STACK [size]`** — reserves stack space; `SP` is initialized to `size` (default 400h = 1 KB).
- **`.DATA` / `.CODE`** — simplified section markers; data declared under `.DATA` is collected into the data area with forward references allowed.
- **`name SEGMENT [options]` / `name ENDS`** — full segment syntax; segment names resolve as immediates (`MOV AX, DATA`).
- **`ASSUME CS:x, DS:y`** — parsed and accepted.
- **`name PROC [NEAR|FAR]` / `name ENDP`** — procedures; the name is callable via `CALL`, and `RET` inside a `FAR` proc behaves as `RETF`.
- **`END [startLabel]`** — stops parsing (everything after is ignored) and sets the execution entry point. With an entry point, a termination stub is pre-pushed so a trailing `RET` in `MAIN` halts cleanly.
- **`name EQU value`** — assembly-time constants; built-ins `@DATA` and `@CODE` resolve to the flat segment base.
- **`OFFSET label`** — address-of operator for data and code labels (`MOV DX, OFFSET msg`).
- `ORG addr` — set code origin (default `100h`, COM model).
- `name DB val, 'str', ?, n DUP(...)` / `name DW val, ...` — byte/word variables (little-endian words).
- Labels (`start:`), comments (`;`), processor directives (`.186`–`.8087`) and emu8086 pragmas (`#make_COM#`) are tolerated.
- Compile-time validation reports unknown mnemonics, wrong operand counts, mismatched PROC/ENDP & SEGMENT/ENDS, and bad END labels with line numbers.

### Example

```asm
.MODEL SMALL
.STACK 200h

.DATA
    msg DB 'Hello from web8086!$'

.CODE
MAIN PROC
    MOV AX, @DATA      ; load data segment
    MOV DS, AX

    LEA DX, msg        ; print $-terminated string via INT 21h
    MOV AH, 09h
    INT 21h

    RET                ; returns to the termination stub -> HLT
MAIN ENDP

END MAIN
```

## Architecture

```
src/emulator/
  CPU.ts                 orchestrator: compile/step/run/reset, interrupts, ports
  Assembler.ts           parser: labels, DB/DW data, REP prefixes, ipToIndex map
  Instruction.ts         operand evaluation ([BX+SI+4], segment overrides, literals)
  Registers.ts           full 8086 register model incl. AH/AL splits
  Flags.ts               bitfield flags + core add/sub/logic flag computation
  Memory.ts              1 MB flat memory, segment:offset addressing
  InstructionSet.ts      mnemonic -> handler registry
  instructions/          one file per category (dataTransfer, arithmetic, logic,
                         controlFlow, stringOps, stack, flagOps, bcdAdjust)
src/components/          Toolbar, TextEditor, RegistersPanel, FlagsList,
                         MemoryView, EmulatorScreen
src/utils/               syntax highlighting, sample program
```

The CPU is a singleton observable; React components subscribe via the `useCPU` hook. Each executed step tracks modified registers/memory so the UI can highlight changes.

## Notes & Limitations

- Source-level interpreter (no real machine-code encoding/ModRM decoding); IP advances by a fixed estimate per instruction.
- Flat memory model: all segments resolve to the same base (0700h), so EXE-style templates work but segments are not physically relocated; CS is read-only as an operand.
- IN/OUT use a virtual port map (reads return the last written value, default 0).
- INTO reports overflow and halts (no IVT vector handlers are loaded).
- DD/DQ/DT data types and MACRO/ENDM expansion are not supported.
- Virtual drives, floppies, and the keyboard buffer are in-memory only (state is lost on reload); VGA palette entries 32–247 are approximated.
