export type CellErrorCode = "#CIRCULAR" | "#ERROR" | "#REF" | "#DIV/0";

export class CellError extends Error {
  code: CellErrorCode;
  friendly: string;
  constructor(code: CellErrorCode, friendly: string) {
    super(friendly);
    this.code = code;
    this.friendly = friendly;
  }
}

export const friendlyMessage = (code: CellErrorCode, detail?: string): string => {
  switch (code) {
    case "#CIRCULAR":
      return detail
        ? `This cell refers back to itself: ${detail}.`
        : "This cell refers back to itself.";
    case "#REF":
      return detail
        ? `The cell ${detail} doesn't exist in this sheet.`
        : "One of the cells you referenced doesn't exist.";
    case "#DIV/0":
      return "You can't divide by zero.";
    case "#ERROR":
    default:
      return detail
        ? `I couldn't read this formula: ${detail}.`
        : "I couldn't read this formula. Check for missing numbers or operators.";
  }
};
