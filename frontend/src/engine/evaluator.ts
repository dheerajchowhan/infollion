import { CellError } from "./errors";
import { AstNode } from "./parser";

export type RefResolver = (ref: string) => number;

export function evaluate(node: AstNode, resolve: RefResolver): number {
  switch (node.kind) {
    case "number":
      return node.value;
    case "ref":
      return resolve(node.ref);
    case "unary":
      return -evaluate(node.operand, resolve);
    case "binary": {
      const l = evaluate(node.left, resolve);
      const r = evaluate(node.right, resolve);
      switch (node.op) {
        case "+":
          return l + r;
        case "-":
          return l - r;
        case "*":
          return l * r;
        case "/":
          if (r === 0) throw new CellError("#DIV/0", "Division by zero");
          return l / r;
      }
    }
  }
}
