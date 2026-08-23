import React, { useMemo, useRef, useEffect, useState } from "react";
import { highlightCode } from "../utils/syntaxHighlight";
import { useCPU } from "../emulator/useCPU";
import { SAMPLE_PROGRAM } from "../utils/sampleProgram";

interface TextEditorProps {
  code: string;
  onChange: (newCode: string) => void;
}

export default function TextEditor({
  code,
  onChange,
}: Partial<TextEditorProps>) {
  const { cpu } = useCPU();
  const [internalCode, setInternalCode] = React.useState(SAMPLE_PROGRAM);
  const [scrollTopState, setScrollTopState] = useState(0);

  const value = code !== undefined ? code : internalCode;
  const setValue = (val: string) => {
    if (onChange) onChange(val);
    else setInternalCode(val);
  };

  const gutterRef = useRef<HTMLDivElement>(null);
  const highlightRef = useRef<HTMLPreElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Active line number (1-based) of next instruction to be executed
  const activeLine = useMemo(() => {
    if (cpu.status === "ready" || cpu.status === "running") {
      const line = cpu.currentInstruction?.sourceLine ?? null;
      return line !== null && line >= 1 ? line : null; // ignore synthetic stubs
    }
    return null;
  }, [cpu.status, cpu.currentInstruction]);

  const lineCount = useMemo(() => {
    return Math.max(1, value.split("\n").length);
  }, [value]);

  const lineNumbers = useMemo(() => {
    return Array.from({ length: lineCount }, (_, index) => index + 1);
  }, [lineCount]);

  // Memoize syntax highlighting so it only re-tokenizes when the code text
  // changes — not on every CPU notification during run mode
  const highlightedCode = useMemo(() => highlightCode(value), [value]);

  const handleScroll = (event: React.UIEvent<HTMLTextAreaElement>) => {
    const { scrollTop, scrollLeft } = event.currentTarget;
    setScrollTopState(scrollTop);
    if (gutterRef.current) {
      gutterRef.current.scrollTop = scrollTop;
    }
    if (highlightRef.current) {
      highlightRef.current.scrollTop = scrollTop;
      highlightRef.current.scrollLeft = scrollLeft;
    }
  };

  // Auto-scroll / jump to active line when running or stepping
  useEffect(() => {
    if (!activeLine || !textareaRef.current) return;

    const textarea = textareaRef.current;
    const lineHeight = 21;
    const lineTop = (activeLine - 1) * lineHeight;
    const lineBottom = lineTop + lineHeight;
    const viewportHeight = textarea.clientHeight - 24; // padding allowance
    const currentScroll = textarea.scrollTop;

    // Check if active line is outside currently visible viewport
    if (
      lineTop < currentScroll ||
      lineBottom > currentScroll + viewportHeight
    ) {
      // Smoothly center the line in the editor viewport
      const targetScroll = Math.max(
        0,
        lineTop - Math.floor(viewportHeight / 2),
      );
      textarea.scrollTop = targetScroll;
      setScrollTopState(targetScroll);

      if (gutterRef.current) {
        gutterRef.current.scrollTop = targetScroll;
      }
      if (highlightRef.current) {
        highlightRef.current.scrollTop = targetScroll;
      }
    }
  }, [activeLine]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Tab key support (inserts 4 spaces)
    if (event.key === "Tab" && !event.shiftKey) {
      event.preventDefault();
      const textarea = textareaRef.current;
      if (!textarea) return;

      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const newValue =
        value.substring(0, start) + "    " + value.substring(end);

      setValue(newValue);

      // Restore cursor position after state update
      setTimeout(() => {
        if (textareaRef.current) {
          textareaRef.current.selectionStart = start + 4;
          textareaRef.current.selectionEnd = start + 4;
        }
      }, 0);
    }
  };

  // Sync scroll on code changes
  useEffect(() => {
    if (textareaRef.current && highlightRef.current && gutterRef.current) {
      highlightRef.current.scrollTop = textareaRef.current.scrollTop;
      highlightRef.current.scrollLeft = textareaRef.current.scrollLeft;
      gutterRef.current.scrollTop = textareaRef.current.scrollTop;
      setScrollTopState(textareaRef.current.scrollTop);
    }
  }, [value]);

  return (
    <div
      className="flex h-full w-full min-h-0 min-w-0 overflow-hidden rounded-md border"
      style={{
        background: "var(--clr-editor-bg)",
        borderColor: "var(--clr-border)",
      }}
      aria-label="8086 Assembly Text Editor"
    >
      {/* Line-number gutter */}
      <div
        className="h-full shrink-0 select-none overflow-hidden border-r text-right"
        style={{
          fontFamily: "var(--font-mono)",
          background: "var(--clr-gutter-bg)",
          borderColor: "var(--clr-border-inner)",
          color: "var(--clr-gutter-text)",
          padding: "12px 8px",
          fontSize: "13px",
        }}
        ref={gutterRef}
        aria-hidden="true"
      >
        {lineNumbers.map((lineNumber) => {
          const isCurrent = activeLine === lineNumber;
          return (
            <div
              key={lineNumber}
              style={{
                height: "21px",
                lineHeight: "21px",
                background: isCurrent ? "#fef08a" : "transparent",
                color: isCurrent ? "#854d0e" : "var(--clr-gutter-text)",
                fontWeight: isCurrent ? "bold" : "normal",
                paddingRight: "2px",
              }}
              className={isCurrent ? "rounded-xs" : ""}
            >
              {lineNumber}
            </div>
          );
        })}
      </div>

      {/* Editor container with syntax highlight overlay */}
      <div
        className="relative h-full min-h-0 min-w-0 flex-1 overflow-hidden"
        style={{ background: "var(--clr-editor-bg)" }}
      >
        {/* Yellow highlight bar for next instruction */}
        {activeLine && activeLine <= lineCount && (
          <div
            className="pointer-events-none absolute left-0 right-0 z-0"
            style={{
              top: `${12 + (activeLine - 1) * 21 - scrollTopState}px`,
              height: "21px",
              background: "rgba(254, 240, 138, 0.75)", // Visible soft yellow highlight
              borderLeft: "3px solid #eab308", // Gold accent indicator on the left
              borderTop: "1px solid rgba(234, 179, 8, 0.4)",
              borderBottom: "1px solid rgba(234, 179, 8, 0.4)",
            }}
          />
        )}

        {/* Highlight display layer underneath */}
        <pre
          ref={highlightRef}
          className="pointer-events-none absolute inset-0 z-1 m-0 box-border h-full w-full overflow-hidden bg-transparent whitespace-pre"
          style={{
            fontFamily: "var(--font-mono)",
            fontSize: "13px",
            lineHeight: "21px",
            padding: "12px",
            tabSize: 4,
            wordBreak: "normal",
          }}
          aria-hidden="true"
        >
          <code>{highlightedCode}</code>
        </pre>

        {/* Interactive transparent textarea on top */}
        <textarea
          ref={textareaRef}
          className="absolute inset-0 z-2 m-0 block box-border h-full w-full resize-none overflow-auto border-0 bg-transparent text-transparent whitespace-pre outline-none selection:bg-blue-300/40"
          style={{
            fontFamily: "var(--font-mono)",
            fontSize: "13px",
            lineHeight: "21px",
            padding: "12px",
            caretColor: "var(--clr-text)",
            tabSize: 4,
            wordBreak: "normal",
          }}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={handleKeyDown}
          onScroll={handleScroll}
          spellCheck={false}
          wrap="off"
          aria-label="Editor input"
        />
      </div>
    </div>
  );
}
