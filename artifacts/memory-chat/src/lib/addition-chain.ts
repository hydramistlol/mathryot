import type { Problem } from "./arithmetic-generator.ts";

/** Returns one of the two visible equations for a three-addend chain. */
export function getAdditionChainStep(problem: Problem, step: number): Problem {
  if (
    problem.operation !== "addition" ||
    problem.missingAddendIndex !== undefined ||
    !problem.terms ||
    problem.terms.length !== 3
  ) {
    throw new Error("Для цепочки нужны три слагаемых");
  }
  if (step !== 0 && step !== 1) throw new Error("Недопустимый шаг цепочки");

  const [first, second, third] = problem.terms;
  const terms = step === 0 ? [first, second] : [first + second, third];
  return {
    ...problem,
    left: terms[0],
    right: terms[1],
    answer: terms[0] + terms[1],
    terms,
    missingAddendIndex: undefined,
  };
}
