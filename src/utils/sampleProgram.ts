/**
 * Canonical sample assembly program shown on first load.
 * Single source of truth shared by App.tsx and TextEditor.tsx.
 * Demonstrates the emu8086-style MASM directives (.MODEL, .STACK, .DATA,
 * .CODE, PROC/ENDP, END) together with DOS services.
 */
export const SAMPLE_PROGRAM = `; ═════════════════════════════════════════════════════
;  web8086 — EXE-style template (MASM directives)
; ═════════════════════════════════════════════════════
.MODEL SMALL
.STACK 200h

.DATA
    msg DB 'Hello from web8086!$'

.CODE
MAIN PROC
    MOV AX, @DATA      ; load data segment (Maroon)
    MOV DS, AX

    LEA DX, msg        ; print $-terminated string via INT 21h
    MOV AH, 09h
    INT 21h

    RET                ; returns to the termination stub -> HLT
MAIN ENDP

END MAIN
`;
