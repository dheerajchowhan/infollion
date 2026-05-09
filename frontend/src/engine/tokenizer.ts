import { CellError } from "./errors";

export type TokenType =
  | "NUMBER"
  | "CELLREF"
  | "PLUS"
  | "MINUS"
  | "STAR"
  | "SLASH"
  | "LPAREN"
  | "RPAREN"
  | "EOF";

export interface Token {
  type: TokenType;
  value: string;
  pos: number;
}

export function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const src = input;

  while (i < src.length) {
    const ch = src[i];

    if (ch === " " || ch === "\t" || ch === "\n") {
      i++;
      continue;
    }

    if (ch === "+") {
      tokens.push({ type: "PLUS", value: "+", pos: i++ });
      continue;
    }
    if (ch === "-") {
      tokens.push({ type: "MINUS", value: "-", pos: i++ });
      continue;
    }
    if (ch === "*") {
      tokens.push({ type: "STAR", value: "*", pos: i++ });
      continue;
    }
    if (ch === "/") {
      tokens.push({ type: "SLASH", value: "/", pos: i++ });
      continue;
    }
    if (ch === "(") {
      tokens.push({ type: "LPAREN", value: "(", pos: i++ });
      continue;
    }
    if (ch === ")") {
      tokens.push({ type: "RPAREN", value: ")", pos: i++ });
      continue;
    }

    // Number (with optional decimal part)
    if (ch >= "0" && ch <= "9") {
      const start = i;
      while (i < src.length && src[i] >= "0" && src[i] <= "9") i++;
      if (src[i] === ".") {
        i++;
        while (i < src.length && src[i] >= "0" && src[i] <= "9") i++;
      }
      tokens.push({ type: "NUMBER", value: src.slice(start, i), pos: start });
      continue;
    }

    // Cell reference: letters followed by digits
    if ((ch >= "A" && ch <= "Z") || (ch >= "a" && ch <= "z")) {
      const start = i;
      while (
        i < src.length &&
        ((src[i] >= "A" && src[i] <= "Z") || (src[i] >= "a" && src[i] <= "z"))
      ) {
        i++;
      }
      if (i >= src.length || src[i] < "0" || src[i] > "9") {
        throw new CellError(
          "#ERROR",
          `Unexpected token "${src.slice(start, i)}" at position ${start}`,
        );
      }
      while (i < src.length && src[i] >= "0" && src[i] <= "9") i++;
      tokens.push({
        type: "CELLREF",
        value: src.slice(start, i).toUpperCase(),
        pos: start,
      });
      continue;
    }

    throw new CellError("#ERROR", `Unexpected character "${ch}" at position ${i}`);
  }

  tokens.push({ type: "EOF", value: "", pos: i });
  return tokens;
}
