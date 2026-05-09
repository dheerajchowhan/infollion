import { CellError } from "./errors";
import { Token, tokenize } from "./tokenizer";

export type AstNode =
  | { kind: "number"; value: number }
  | { kind: "ref"; ref: string }
  | { kind: "binary"; op: "+" | "-" | "*" | "/"; left: AstNode; right: AstNode }
  | { kind: "unary"; op: "-"; operand: AstNode };

export interface ParseResult {
  ast: AstNode;
  refs: Set<string>;
}

export function parseFormula(input: string): ParseResult {
  const tokens = tokenize(input);
  const refs = new Set<string>();
  let pos = 0;

  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  const expect = (type: string) => {
    const t = peek();
    if (t.type !== type) {
      throw new CellError(
        "#ERROR",
        `Expected ${type} but got ${t.type === "EOF" ? "end of input" : `"${t.value}"`}`,
      );
    }
    return consume();
  };

  // expr -> term (('+'|'-') term)*
  const parseExpr = (): AstNode => {
    let left = parseTerm();
    while (peek().type === "PLUS" || peek().type === "MINUS") {
      const op = consume().value as "+" | "-";
      const right = parseTerm();
      left = { kind: "binary", op, left, right };
    }
    return left;
  };

  // term -> factor (('*'|'/') factor)*
  const parseTerm = (): AstNode => {
    let left = parseFactor();
    while (peek().type === "STAR" || peek().type === "SLASH") {
      const op = consume().value as "*" | "/";
      const right = parseFactor();
      left = { kind: "binary", op, left, right };
    }
    return left;
  };

  // factor -> NUMBER | CELLREF | '(' expr ')' | '-' factor
  const parseFactor = (): AstNode => {
    const t = peek();
    if (t.type === "NUMBER") {
      consume();
      const n = parseFloat(t.value);
      if (!Number.isFinite(n)) {
        throw new CellError("#ERROR", `Invalid number "${t.value}"`);
      }
      return { kind: "number", value: n };
    }
    if (t.type === "CELLREF") {
      consume();
      refs.add(t.value);
      return { kind: "ref", ref: t.value };
    }
    if (t.type === "LPAREN") {
      consume();
      const inner = parseExpr();
      expect("RPAREN");
      return inner;
    }
    if (t.type === "MINUS") {
      consume();
      return { kind: "unary", op: "-", operand: parseFactor() };
    }
    if (t.type === "PLUS") {
      // unary plus — just skip
      consume();
      return parseFactor();
    }
    throw new CellError(
      "#ERROR",
      t.type === "EOF"
        ? "The formula ends unexpectedly. Did you forget a value?"
        : `Unexpected token "${t.value}"`,
    );
  };

  const ast = parseExpr();
  if (peek().type !== "EOF") {
    throw new CellError("#ERROR", `Unexpected trailing token "${peek().value}"`);
  }
  return { ast, refs };
}

// Re-export so callers can import { Token } from "./parser" if convenient
export type { Token };
