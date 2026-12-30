const operators = new Map([
  ["addition", "+"],
  ["subtraction", "−"],
  ["multiplication", "×"],
  ["division", "÷"],
]);

// Parse only the grammar produced by the arithmetic trainer. No expression evaluation.
function decimal(value: string) {
  if (!/^-?(?:\d+|\d*[.,]\d+)$/.test(value)) return NaN;
  const n = Number(value.replace(",", "."));
  return Math.abs(n) <= 999999999 ? n : NaN;
}

export function grade(
  category: string,
  expression: string,
  answer: string | null,
  claimed: string,
) {
  const symbol = operators.get(category);
  if (!symbol) return null;
  const sides = expression.split("=").map((part) => part.trim());
  const terms = sides[0].split(symbol).map((term) => term.trim());
  const blanks = terms.filter((t) => t === "?").length;
  const product = category === "multiplication" || category === "division";
  if (
    terms.length < 2 ||
    terms.length > (product ? 2 : 3) ||
    blanks > 1 ||
    sides.length !== blanks + 1
  )
    return null;
  const target = blanks ? decimal(sides[1]) : 0;
  if (
    !Number.isFinite(target) ||
    terms.some((t) => t !== "?" && !Number.isFinite(decimal(t)))
  )
    return null;
  if (category === "division" && decimal(terms[1]) === 0) return null;
  if (answer === null)
    return claimed === "skip" || claimed === "timeout" ? claimed : null;
  const submitted = decimal(answer.trim());
  if (!Number.isFinite(submitted)) return null;
  const values = terms.map((t) => (t === "?" ? submitted : decimal(t)));
  let result: number;
  switch (symbol) {
    case "+":
      result = values.reduce((a, b) => a + b);
      break;
    case "−":
      result = values.reduce((a, b) => a - b);
      break;
    case "×":
      result = values[0] * values[1];
      break;
    default:
      result = values[0] / values[1];
  }
  const expected = blanks ? target : submitted;
  // Products use hundredths. For missing terms avoid rounding the submitted number.
  if (symbol === "×" && !blanks) result = Math.round(result * 100) / 100;
  const equal =
    result === expected ||
    (symbol === "×" &&
      blanks &&
      Math.abs(result - expected) <= Number.EPSILON * Math.abs(expected));
  return equal ? "correct" : "wrong";
}
