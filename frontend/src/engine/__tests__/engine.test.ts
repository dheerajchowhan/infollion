import { describe, expect, it } from "vitest";
import { SpreadsheetEngine, displayValue } from "../engine";
import { colToLetters, lettersToCol, parseRef, toRef } from "../cellRef";

const display = (eng: SpreadsheetEngine, ref: string) => displayValue(eng.getValue(ref));

describe("cellRef", () => {
  it("converts column index to letters", () => {
    expect(colToLetters(0)).toBe("A");
    expect(colToLetters(25)).toBe("Z");
    expect(colToLetters(26)).toBe("AA");
  });
  it("round-trips ref ↔ coord", () => {
    expect(parseRef("A1")).toEqual({ col: 0, row: 0 });
    expect(parseRef("J10")).toEqual({ col: 9, row: 9 });
    expect(toRef({ col: 0, row: 0 })).toBe("A1");
    expect(toRef({ col: 9, row: 9 })).toBe("J10");
  });
  it("rejects garbage refs", () => {
    expect(parseRef("1A")).toBeNull();
    expect(parseRef("")).toBeNull();
  });
  it("lettersToCol inverse", () => {
    expect(lettersToCol("A")).toBe(0);
    expect(lettersToCol("Z")).toBe(25);
    expect(lettersToCol("AA")).toBe(26);
  });
});

describe("plain values", () => {
  it("stores numbers", () => {
    const e = new SpreadsheetEngine();
    e.setCellRaw("A1", "5");
    expect(display(e, "A1")).toBe("5");
  });
  it("stores text", () => {
    const e = new SpreadsheetEngine();
    e.setCellRaw("A1", "hello");
    expect(display(e, "A1")).toBe("hello");
  });
  it("clears on empty input", () => {
    const e = new SpreadsheetEngine();
    e.setCellRaw("A1", "5");
    e.setCellRaw("A1", "");
    expect(display(e, "A1")).toBe("");
  });
});

describe("formula parsing & precedence", () => {
  it("respects precedence: =1+2*3 → 7", () => {
    const e = new SpreadsheetEngine();
    e.setCellRaw("A1", "=1+2*3");
    expect(display(e, "A1")).toBe("7");
  });
  it("respects parentheses: =(1+2)*3 → 9", () => {
    const e = new SpreadsheetEngine();
    e.setCellRaw("A1", "=(1+2)*3");
    expect(display(e, "A1")).toBe("9");
  });
  it("supports unary minus", () => {
    const e = new SpreadsheetEngine();
    e.setCellRaw("A1", "=-5+10");
    expect(display(e, "A1")).toBe("5");
  });
  it("supports decimals", () => {
    const e = new SpreadsheetEngine();
    e.setCellRaw("A1", "=1.5+2.5");
    expect(display(e, "A1")).toBe("4");
  });
});

describe("PDF example scenario", () => {
  it("A1=5, B1==A1+3 → 8; C1==B1*2 → 16", () => {
    const e = new SpreadsheetEngine();
    e.setCellRaw("A1", "5");
    e.setCellRaw("B1", "=A1+3");
    e.setCellRaw("C1", "=B1*2");
    expect(display(e, "B1")).toBe("8");
    expect(display(e, "C1")).toBe("16");
  });

  it("changing A1 cascades to B1 and C1", () => {
    const e = new SpreadsheetEngine();
    e.setCellRaw("A1", "5");
    e.setCellRaw("B1", "=A1+3");
    e.setCellRaw("C1", "=B1*2");
    const changed = e.setCellRaw("A1", "10");
    expect(display(e, "B1")).toBe("13");
    expect(display(e, "C1")).toBe("26");
    expect(changed.has("A1")).toBe(true);
    expect(changed.has("B1")).toBe(true);
    expect(changed.has("C1")).toBe(true);
  });

  it("multi-ref formula =(C1+D1)/3", () => {
    const e = new SpreadsheetEngine();
    e.setCellRaw("C1", "10");
    e.setCellRaw("D1", "20");
    e.setCellRaw("E1", "=(C1+D1)/3");
    expect(display(e, "E1")).toBe("10");
  });
});

describe("circular reference detection", () => {
  it("detects A2==B2; B2==A2 cycle", () => {
    const e = new SpreadsheetEngine();
    e.setCellRaw("A2", "=B2");
    e.setCellRaw("B2", "=A2");
    expect(display(e, "A2")).toBe("#CIRCULAR");
    expect(display(e, "B2")).toBe("#CIRCULAR");
  });

  it("detects 3-cell cycle A→B→C→A", () => {
    const e = new SpreadsheetEngine();
    e.setCellRaw("A1", "=B1");
    e.setCellRaw("B1", "=C1");
    e.setCellRaw("C1", "=A1");
    expect(display(e, "A1")).toBe("#CIRCULAR");
    expect(display(e, "B1")).toBe("#CIRCULAR");
    expect(display(e, "C1")).toBe("#CIRCULAR");
  });

  it("self-reference is circular", () => {
    const e = new SpreadsheetEngine();
    e.setCellRaw("A1", "=A1+1");
    expect(display(e, "A1")).toBe("#CIRCULAR");
  });

  it("breaking the cycle restores normal evaluation", () => {
    const e = new SpreadsheetEngine();
    e.setCellRaw("A2", "=B2");
    e.setCellRaw("B2", "=A2");
    expect(display(e, "A2")).toBe("#CIRCULAR");
    e.setCellRaw("B2", "5");
    expect(display(e, "B2")).toBe("5");
    expect(display(e, "A2")).toBe("5");
  });

  it("does not freeze on a long chain", () => {
    const e = new SpreadsheetEngine(100, 100);
    for (let i = 1; i < 50; i++) {
      e.setCellRaw(`A${i}`, `=A${i + 1}`);
    }
    e.setCellRaw("A50", "=A1"); // close the loop
    expect(display(e, "A1")).toBe("#CIRCULAR");
    expect(display(e, "A25")).toBe("#CIRCULAR");
  });
});

describe("error handling", () => {
  it("malformed formula =A1+ → #ERROR, doesn't break siblings", () => {
    const e = new SpreadsheetEngine();
    e.setCellRaw("A1", "5");
    e.setCellRaw("B1", "=A1+");
    e.setCellRaw("C1", "=A1*2");
    expect(display(e, "B1")).toBe("#ERROR");
    expect(display(e, "A1")).toBe("5");
    expect(display(e, "C1")).toBe("10");
  });

  it("out-of-bounds reference → #REF", () => {
    const e = new SpreadsheetEngine(10, 10);
    e.setCellRaw("A1", "=Z99");
    expect(display(e, "A1")).toBe("#REF");
  });

  it("division by zero → #DIV/0", () => {
    const e = new SpreadsheetEngine();
    e.setCellRaw("A1", "=1/0");
    expect(display(e, "A1")).toBe("#DIV/0");
  });

  it("error propagates to dependents", () => {
    const e = new SpreadsheetEngine();
    e.setCellRaw("A1", "=1/0");
    e.setCellRaw("B1", "=A1+1");
    expect(display(e, "B1")).toBe("#DIV/0");
  });

  it("text in arithmetic → #ERROR", () => {
    const e = new SpreadsheetEngine();
    e.setCellRaw("A1", "hello");
    e.setCellRaw("B1", "=A1+1");
    expect(display(e, "B1")).toBe("#ERROR");
  });
});

describe("snapshot / load", () => {
  it("round-trips a sheet", () => {
    const e = new SpreadsheetEngine();
    e.setCellRaw("A1", "5");
    e.setCellRaw("B1", "=A1+3");
    const snap = e.serialize();
    const e2 = new SpreadsheetEngine();
    e2.load(snap);
    expect(display(e2, "B1")).toBe("8");
  });
});

describe("optimized recalc", () => {
  it("only recomputes descendants of the changed cell", () => {
    const e = new SpreadsheetEngine();
    e.setCellRaw("A1", "1");
    e.setCellRaw("A2", "=A1+1");
    e.setCellRaw("B1", "100");
    e.setCellRaw("B2", "=B1+1");
    const changed = e.setCellRaw("A1", "10");
    expect(changed.has("A1")).toBe(true);
    expect(changed.has("A2")).toBe(true);
    expect(changed.has("B1")).toBe(false);
    expect(changed.has("B2")).toBe(false);
  });
});
