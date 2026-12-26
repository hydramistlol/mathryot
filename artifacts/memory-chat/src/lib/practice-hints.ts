import type { Operation, Problem } from "./arithmetic-generator";

const numbers = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 });
export const fmt = (n: number) => numbers.format(n);
export const signs = {
  addition: "+",
  subtraction: "−",
  multiplication: "×",
  division: "÷",
};
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const join = (xs: number[], sign = "+") => xs.map(fmt).join(` ${sign} `);
const parts = (x: number) =>
  String(x)
    .split("")
    .reverse()
    .map((digit, i) => Number(digit) * 10 ** i)
    .reverse()
    .filter(Boolean);
const step = (title: string, calculation: string, explanation = "") => ({
  title,
  calculation,
  explanation,
});
function lesson(
  method: string,
  why: string,
  tip: string,
  steps: ReturnType<typeof step>[],
  alternative = "",
) {
  return { method, why, tip, steps, alternative };
}

// Prefer a larger round target when several targets are equally close.
function roundUp(x: number) {
  for (const unit of [10000, 1000, 100, 10]) {
    const target = Math.ceil(x / unit) * unit;
    if (target > x && target - x <= Math.min(3, unit / 5)) return target;
  }
  return x;
}

function add(xs: number[]) {
  if (xs.length === 3) {
    for (const unit of [1000, 100, 10]) {
      for (let i = 0; i < 3; i++) {
        const pair = xs.filter((_, k) => k !== i),
          subtotal = sum(pair);
        if (subtotal % unit === 0)
          return lesson(
            "Удобная пара",
            `Посмотрите на ${fmt(pair[0])} и ${fmt(pair[1])}. Вместе они дают круглое число.`,
            "Слагаемые можно менять местами. Ищите пару, которую легко сложить первой.",
            [
              step("Сложите удобную пару", `${join(pair)} = ${fmt(subtotal)}`),
              step(
                "Прибавьте оставшееся число",
                `${fmt(subtotal)} + ${fmt(xs[i])} = ${fmt(sum(xs))}`,
              ),
            ],
          );
      }
    }
    const subtotals: number[] = [];
    const steps = [1000, 100, 10, 1].flatMap((p, i) => {
      const values = xs.map((x) => (Math.floor(x / p) % 10) * p);
      if (!sum(values)) return [];
      subtotals.push(sum(values));
      return [
        step(
          [
            "Сложите тысячи",
            "Сложите сотни",
            "Сложите десятки",
            "Сложите единицы",
          ][i],
          `${join(values)} = ${fmt(sum(values))}`,
        ),
      ];
    });
    if (subtotals.length > 1)
      steps.push(
        step("Соберите сумму", `${join(subtotals)} = ${fmt(sum(xs))}`),
      );
    else
      return lesson(
        "Сложение по очереди",
        "Начните с двух первых чисел.",
        "Прибавляйте по одному числу, удерживая в уме промежуточную сумму.",
        [
          step(
            "Сложите первые два числа",
            `${join(xs.slice(0, 2))} = ${fmt(xs[0] + xs[1])}`,
          ),
          step(
            "Прибавьте третье",
            `${fmt(xs[0] + xs[1])} + ${fmt(xs[2])} = ${fmt(sum(xs))}`,
          ),
        ],
      );
    return lesson(
      "Сложение по разрядам",
      "Сложите отдельно числа каждого разряда. Начните со старшего.",
      "Если в разряде получилось больше девяти единиц, сохраняйте всю сумму до последнего шага.",
      steps,
    );
  }
  const [a, b] = xs;
  if (a === 1 || b === 1) {
    const start = Math.max(a, b);
    return lesson(
      "Следующее число",
      `Назовите число, которое идёт сразу после ${fmt(start)}.`,
      "Прибавить единицу — значит сделать один шаг вперёд.",
      [
        step(
          "Сделайте один шаг вперёд",
          `${fmt(start)} + 1 = ${fmt(start + 1)}`,
        ),
      ],
    );
  }
  if (a === b)
    return lesson(
      "Удвоение",
      "Слагаемые одинаковые. Вспомните, как удвоить одно из них.",
      "Сложить число с самим собой можно умножением на два.",
      [step("Возьмите число два раза", `${fmt(a)} × 2 = ${fmt(a * 2)}`)],
    );
  const x = [a, b].find((v) => v >= 18 && roundUp(v) > v);
  if (x) {
    const target = roundUp(x),
      extra = target - x,
      other = sum(xs) - x;
    return lesson(
      "Округление с компенсацией",
      `До ${fmt(target)} числу ${fmt(x)} не хватает всего ${extra}. С круглым числом складывать проще.`,
      "На сколько увеличили слагаемое, столько же вычтите в конце.",
      [
        step(
          "Дополните до круглого числа",
          `${fmt(x)} + ${extra} = ${fmt(target)}`,
        ),
        step(
          "Прибавьте второе слагаемое",
          `${fmt(target)} + ${fmt(other)} = ${fmt(target + other)}`,
        ),
        step(
          "Уберите лишнее",
          `${fmt(target + other)} − ${extra} = ${fmt(sum(xs))}`,
        ),
      ],
      other > extra
        ? `Можно перенести ${extra} из другого слагаемого. Тогда сумма не изменится. ${fmt(target)} + ${fmt(other - extra)} = ${fmt(sum(xs))}.`
        : "",
    );
  }
  let current = a;
  const steps = [];
  const carry = (a % 10) + (b % 10) >= 10;
  for (const part of parts(b)) {
    const gap = 10 - (current % 10);
    if (part < 10 && part > gap) {
      steps.push(
        step(
          "Дойдите до следующего десятка",
          `${fmt(current)} + ${gap} = ${fmt(current + gap)}`,
          `Разделите ${part} на удобные части. ${part} = ${gap} + ${part - gap}.`,
        ),
      );
      current += gap;
      steps.push(
        step(
          "Прибавьте остаток",
          `${fmt(current)} + ${part - gap} = ${fmt(current + part - gap)}`,
        ),
      );
      current += part - gap;
    } else {
      steps.push(
        step(
          `Прибавьте ${fmt(part)}`,
          `${fmt(current)} + ${fmt(part)} = ${fmt(current + part)}`,
        ),
      );
      current += part;
    }
  }
  return lesson(
    carry ? "Дополнение до десятка" : "Сложение по частям",
    b >= 10
      ? `Прибавляйте ${fmt(b)} по разрядам, начиная с самой крупной части.`
      : carry
        ? "Сколько не хватает первому числу до следующего десятка?"
        : "Начните с первого числа и отсчитайте вперёд столько единиц, сколько показывает второе.",
    "При переходе через десяток сначала дойдите до круглого числа.",
    steps,
  );
}

function subtract(a: number, b: number) {
  if (b === 1)
    return lesson(
      "Предыдущее число",
      `Какое число стоит перед ${fmt(a)}?`,
      "Вычесть единицу — значит сделать один шаг назад.",
      [step("Сделайте один шаг назад", `${fmt(a)} − 1 = ${fmt(a - 1)}`)],
    );
  const target = roundUp(b),
    extra = target - b;
  if (b > 0 && a > b && ((b >= 10 && a - b <= 10) || a % 100 === 0)) {
    let current = b;
    const jumps: number[] = [];
    const steps = [];
    for (const unit of [10, 100, 1000, 10000]) {
      const end = Math.min(a, Math.ceil(current / unit) * unit);
      if (end <= current) continue;
      jumps.push(end - current);
      steps.push(
        step(
          `Дойдите до ${fmt(end)}`,
          `${fmt(current)} + ${fmt(end - current)} = ${fmt(end)}`,
        ),
      );
      current = end;
    }
    if (jumps.length > 1)
      steps.push(
        step("Сложите прибавленные части", `${join(jumps)} = ${fmt(a - b)}`),
      );
    return lesson(
      "Расстояние между числами",
      `Сколько не хватает от ${fmt(b)} до ${fmt(a)}? Двигайтесь вверх через круглые числа.`,
      "Разность равна тому, сколько нужно прибавить к меньшему числу, чтобы получить большее.",
      steps,
      extra && target <= a
        ? `Вычтите ${fmt(target)}, затем верните ${extra}. Получится ${fmt(a)} − ${fmt(target)} + ${extra} = ${fmt(a - b)}.`
        : "",
    );
  }
  if (extra && target <= a && b >= 18)
    return lesson(
      "Округление с возвратом",
      `Вместо ${fmt(b)} удобно вычесть ${fmt(target)}. Подумайте, сколько придётся вернуть.`,
      "Если вычли больше, чем нужно, верните разницу сложением.",
      [
        step(
          "Вычтите круглое число",
          `${fmt(a)} − ${fmt(target)} = ${fmt(a - target)}`,
        ),
        step("Найдите лишнюю часть", `${fmt(target)} − ${fmt(b)} = ${extra}`),
        step("Верните её", `${fmt(a - target)} + ${extra} = ${fmt(a - b)}`),
      ],
    );
  let current = a;
  const steps = [];
  for (let part of parts(b)) {
    const unit = 10 ** String(part).length;
    const available = current % unit;
    if (available && available < part) {
      steps.push(
        step(
          "Дойдите до круглого числа",
          `${fmt(current)} − ${fmt(available)} = ${fmt(current - available)}`,
          `Из ${fmt(part)} останется вычесть ${fmt(part - available)}.`,
        ),
      );
      current -= available;
      part -= available;
    }
    steps.push(
      step(
        `Вычтите ${fmt(part)}`,
        `${fmt(current)} − ${fmt(part)} = ${fmt(current - part)}`,
      ),
    );
    current -= part;
  }
  return lesson(
    "Вычитание по частям",
    b < 10
      ? "Отсчитывайте назад. Если единиц мало, сначала дойдите до предыдущего десятка."
      : `Разберите ${fmt(b)} по разрядам и вычитайте по одной части.`,
    "Следите за тем, сколько уже вычли и сколько ещё осталось.",
    steps,
  );
}

function multiply(a: number, b: number): ReturnType<typeof lesson> {
  const result = a * b;
  const product = (x: number, y: number) =>
    `${fmt(x)} × ${fmt(y)} = ${fmt(x * y)}`;
  if (b === 1)
    return lesson(
      "Одна группа",
      "Сколько останется, если взять число один раз?",
      "При умножении на единицу число не меняется.",
      [step("Возьмите число один раз", product(a, b))],
    );
  if (b < 1) {
    const divisor = Math.round(1 / b);
    return lesson(
      "Часть числа",
      `${fmt(b)} — это 1/${divisor}. Разделите число на ${divisor} равных частей и возьмите одну.`,
      "Умножение на долю единицы можно заменить делением.",
      [step("Найдите одну часть", `${fmt(a)} ÷ ${divisor} = ${fmt(result)}`)],
    );
  }
  if (b === 11 && a >= 10 && a < 100) {
    const tens = Math.floor(a / 10),
      units = a % 10,
      s = tens + units;
    return lesson(
      "Двузначное число на 11",
      "Последняя цифра останется прежней. Чтобы найти среднюю, сложите обе цифры исходного числа.",
      "Если сумма цифр больше девяти, перенесите единицу в сотни.",
      [
        step("Сложите цифры", `${tens} + ${units} = ${s}`),
        ...(s >= 10
          ? [
              step(
                "Перенесите десяток в сотни",
                `${tens} + 1 = ${tens + 1}`,
                `В середине оставьте ${s % 10}.`,
              ),
            ]
          : []),
        step(
          "Соберите число",
          product(a, b),
          `Слева запишите ${tens + Math.floor(s / 10)}, в середине ${s % 10}, справа ${units}.`,
        ),
      ],
      `11 = 10 + 1. Поэтому ${fmt(a * 10)} + ${fmt(a)} = ${fmt(result)}.`,
    );
  }
  if (
    a % 10 === 1 &&
    b % 10 === 1 &&
    a >= 11 &&
    b >= 11 &&
    a < 100 &&
    b < 100
  ) {
    const x = a - 1,
      y = b - 1;
    return lesson(
      "Оба числа оканчиваются на 1",
      `Представьте множители как ${x} + 1 и ${y} + 1. Сначала перемножьте круглые части.`,
      "Каждая единица даёт по одной копии другого круглого числа. Ещё одна единица получается из 1 × 1.",
      [
        step("Перемножьте десятки", product(x, y)),
        step(
          "Сложите две перекрёстные части",
          `${x} × 1 + 1 × ${y} = ${x + y}`,
        ),
        step(
          "Добавьте все части и единицу",
          `${fmt(x * y)} + ${x + y} + 1 = ${fmt(result)}`,
        ),
      ],
    );
  }
  if ([2, 4, 8].includes(b)) {
    const steps = [];
    for (let n = a; n < result && n > 0; n *= 2)
      steps.push(
        step("Удвойте число", `${fmt(n)} + ${fmt(n)} = ${fmt(n * 2)}`),
      );
    return lesson(
      "Удвоение",
      `Чтобы умножить на ${b}, удваивайте число. Число удвоений — ${Math.log2(b)}.`,
      "Каждое удвоение увеличивает количество групп в два раза.",
      steps,
    );
  }
  if ([5, 25, 50, 75, 125].includes(b)) {
    const scale = b === 5 ? 10 : b === 125 ? 1000 : 100,
      factor = b === 75 ? 3 : 1,
      divisor = (scale * factor) / b;
    const first = a % divisor === 0;
    let n = a;
    const steps = [];
    if (!first) {
      steps.push(step("Умножьте на круглое число", product(a, scale)));
      n *= scale;
    }
    steps.push(
      step(
        `Разделите на ${divisor}`,
        `${fmt(n)} ÷ ${divisor} = ${fmt(n / divisor)}`,
      ),
    );
    n /= divisor;
    if (factor > 1) {
      steps.push(step("Возьмите три такие части", product(n, factor)));
      n *= factor;
    }
    if (first) steps.push(step("Умножьте на круглое число", product(n, scale)));
    return lesson(
      "Доля круглого числа",
      `${b} = ${fmt(scale)} ÷ ${divisor}${factor > 1 ? " × 3" : ""}. ${first ? `Число ${fmt(a)} делится на ${divisor} без остатка. Начните с деления.` : `Сначала умножьте на ${fmt(scale)}, чтобы при делении не появились дроби.`}`,
      "Если исходное число делится без остатка, деление можно выполнить первым.",
      steps,
    );
  }
  const rounded = roundUp(b);
  if (rounded - b === 1 || b === 49) {
    return lesson(
      "Одна лишняя группа",
      `${b} на единицу меньше ${fmt(rounded)}. Возьмите на одну группу больше.`,
      "Чтобы убрать лишнюю группу, вычтите исходное число один раз.",
      [
        step("Умножьте на круглое число", product(a, rounded)),
        step(
          "Вычтите одну группу",
          `${fmt(a * rounded)} − ${fmt(a)} = ${fmt(result)}`,
        ),
      ],
    );
  }
  const factors =
    b === 3 ? [2, 1] : b === 6 ? [5, 1] : b === 7 ? [5, 2] : parts(b);
  const steps = factors.map((x) =>
    step(
      `Умножьте на ${fmt(x)}`,
      product(a, x),
      x >= 10
        ? `Сначала ${product(a, Number(String(x)[0]))}. Затем умножьте результат на ${fmt(10 ** (String(x).length - 1))}.`
        : "",
    ),
  );
  if (factors.length > 1)
    steps.push(
      step(
        "Сложите результаты",
        `${join(factors.map((x) => x * a))} = ${fmt(result)}`,
      ),
    );
  return lesson(
    "Умножение по частям",
    factors.length > 1
      ? `Разложите второй множитель. ${fmt(b)} = ${join(factors)}. Умножьте каждую часть на ${fmt(a)}.`
      : `Умножьте на ${String(b)[0]}, затем допишите столько нулей, сколько в конце числа ${fmt(b)}.`,
    "Множитель можно заменить суммой удобных частей.",
    steps,
  );
}

function divide(a: number, b: number) {
  const result = a / b;
  if ([5, 25, 50, 125].includes(b)) {
    const scale = b === 5 ? 10 : b === 125 ? 1000 : 100,
      factor = scale / b;
    return lesson(
      "Круглый делитель",
      `Умножьте оба числа на ${factor}. Тогда вместо ${b} получится ${fmt(scale)}.`,
      "Если умножить оба числа на один и тот же ненулевой множитель, частное не изменится.",
      [
        step("Преобразуйте делитель", `${b} × ${factor} = ${fmt(scale)}`),
        step(
          "Так же измените делимое",
          `${fmt(a)} × ${factor} = ${fmt(a * factor)}`,
        ),
        step(
          "Разделите",
          `${fmt(a * factor)} ÷ ${fmt(scale)} = ${fmt(result)}`,
        ),
      ],
    );
  }
  if ([4, 8].includes(b) && a >= 100) {
    const steps = [];
    for (let i = 0; i < Math.log2(b); i++) {
      const n = a / 2 ** i;
      steps.push(step("Найдите половину", `${fmt(n)} ÷ 2 = ${fmt(n / 2)}`));
    }
    return lesson(
      "Деление пополам",
      `${b} = ${Array(Math.log2(b)).fill("2").join(" × ")}. Делите на 2 по очереди.`,
      "Деление на произведение можно выполнить по одному множителю.",
      steps,
    );
  }
  const near = Math.ceil(a / (10 * b)) * 10;
  if (near * b - a === b) {
    return lesson(
      "Ближайший десяток групп",
      `Умножайте ${fmt(b)} на десятки. Ищите произведение чуть больше ${fmt(a)}.`,
      "Если разница равна делителю, уберите одну группу.",
      [
        step(
          "Попробуйте круглое число групп",
          `${fmt(b)} × ${fmt(near)} = ${fmt(near * b)}`,
        ),
        step("Посчитайте лишнее", `${fmt(near * b)} − ${fmt(a)} = ${fmt(b)}`),
        step("Уберите одну группу", `${fmt(near)} − 1 = ${fmt(result)}`),
      ],
    );
  }
  const steps = [],
    groups: number[] = [];
  let rest = a;
  while (rest >= b) {
    let scale = 1;
    while (scale * 10 * b <= rest) scale *= 10;
    let count = scale;
    while ((count + scale) * b <= rest) count += scale;
    if (scale === 1 && count > 5 && count < 9) count = 5;
    groups.push(count);
    steps.push(
      step(
        "Подберите число групп",
        `${fmt(b)} × ${fmt(count)} = ${fmt(b * count)}`,
        count * b === rest
          ? "Получилось ровно столько, сколько оставалось."
          : count === 5
            ? "Начните с пяти групп. Это половина от десяти групп."
            : `Если взять ${fmt(count + scale)}, получится ${fmt((count + scale) * b)}. Это больше ${fmt(rest)}.`,
      ),
    );
    if (rest > count * b)
      steps.push(
        step(
          "Узнайте, сколько осталось",
          `${fmt(rest)} − ${fmt(count * b)} = ${fmt(rest - count * b)}`,
        ),
      );
    rest -= count * b;
  }
  if (groups.length === 1) {
    steps[0] = step(
      "Найдите множитель",
      `${fmt(a)} ÷ ${fmt(b)} = ${fmt(result)}`,
      `Проверим умножением. ${fmt(b)} × ${fmt(result)} = ${fmt(a)}.`,
    );
  }
  if (groups.length > 1)
    steps.push(step("Сколько всего групп", `${join(groups)} = ${fmt(result)}`));
  return lesson(
    "Подбор умножением",
    `Сколько групп по ${fmt(b)} помещается в ${fmt(a)}? ${a >= b * 10 ? "Попробуйте сначала сотни или десятки групп." : "Вспомните таблицу умножения."}`,
    "Вычитайте только полные группы. Складывайте числа групп, а не их размеры.",
    steps,
  );
}

type Exercise = Pick<
  Problem,
  "operation" | "left" | "right" | "terms" | "missingAddendIndex"
>;
function solve(op: Operation, xs: number[]) {
  const [a, b] = xs;
  switch (op) {
    case "addition":
      return add(xs);
    case "subtraction": {
      if (xs.length === 2) return subtract(a, b);
      const rest = xs.slice(1);
      const plan = subtract(a, sum(rest));
      return {
        ...plan,
        why: "Сначала сложите всё, что нужно вычесть. Затем вычтите эту сумму один раз.",
        steps: [
          step("Сколько всего вычитаем", `${join(rest)} = ${fmt(sum(rest))}`),
          ...plan.steps,
        ],
      };
    }
    case "multiplication":
      return multiply(a, b);
    case "division":
      return divide(a, b);
  }
}

export function buildHint({
  operation,
  left,
  right,
  terms,
  missingAddendIndex: index,
}: Exercise) {
  const xs = terms ?? [left, right];
  const total =
    operation === "addition"
      ? sum(xs)
      : operation === "subtraction"
        ? xs[0] - sum(xs.slice(1))
        : operation === "multiplication"
          ? left * right
          : left / right;
  const symbol = signs[operation];
  const problem =
    xs.map((n, i) => (i === index ? "?" : fmt(n))).join(` ${symbol} `) +
    " = " +
    (index === undefined ? "?" : fmt(total));
  const check =
    index !== undefined
      ? `${join(xs, symbol)} = ${fmt(total)}`
      : operation === "addition"
        ? `${fmt(total)} − ${join(xs.slice(1), "−")} = ${fmt(xs[0])}`
        : operation === "subtraction"
          ? `${fmt(total)} + ${join(xs.slice(1))} = ${fmt(xs[0])}`
          : operation === "multiplication"
            ? `${fmt(total)} ÷ ${fmt(right)} = ${fmt(left)}`
            : `${fmt(total)} × ${fmt(right)} = ${fmt(left)}`;
  if (index === undefined) return { problem, check, ...solve(operation, xs) };

  const known = xs.filter((_, i) => i !== index);
  const prefix: ReturnType<typeof step>[] = [];
  let why: string, op: Operation, values: number[];
  switch (operation) {
    case "addition":
      why =
        "Сколько не хватает от известной части до всей суммы? Вычтите из суммы всё, что уже известно.";
      if (known.length > 1)
        prefix.push(
          step(
            "Сложите известные числа",
            `${join(known)} = ${fmt(sum(known))}`,
          ),
        );
      op = "subtraction";
      values = [total, sum(known)];
      break;
    case "subtraction":
      if (index === 0) {
        why =
          "Нужно восстановить исходное число. Прибавьте к остатку всё, что вычли.";
        op = "addition";
        values = [total, ...known];
      } else {
        why =
          "Вычтите из исходного числа остаток. Если известна часть убранного, вычтите и её.";
        op = "subtraction";
        values = [left, total, ...known.slice(1)];
      }
      break;
    case "multiplication":
      why = "Известно произведение. Разделите его на известный множитель.";
      op = "division";
      values = [total, known[0]];
      break;
    case "division":
      why =
        index === 0
          ? "Известны число равных групп и размер каждой. Перемножьте их, чтобы узнать, сколько было всего."
          : "Известно, сколько было всего и сколько в одной группе. Разделите первое число на размер группы.";
      op = index === 0 ? "multiplication" : "division";
      values = index === 0 ? [total, right] : [left, total];
      break;
  }
  // Fractional factors can make the inverse division non-integral.
  const inverse = join(values, signs[op]);
  if (
    op === "division" &&
    (values[0] < values[1] || values.some((n) => !Number.isInteger(n)))
  ) {
    const [a, b] = values;
    const scale =
      Number.isInteger(a) && Number.isInteger(b)
        ? 1
        : Number.isInteger(a * 10) && Number.isInteger(b * 10)
          ? 10
          : 100;
    const x = Math.round(a * scale),
      y = Math.round(b * scale);
    const steps =
      scale === 1
        ? []
        : [
            step(
              "Уберите запятые",
              `${inverse} = ${fmt(x)} ÷ ${fmt(y)}`,
              `Умножьте оба числа на ${scale}.`,
            ),
          ];
    if (x < y) {
      steps.push(
        step(
          "Перейдите к сотым",
          `${fmt(x * 100)} ÷ ${fmt(y)} = ${fmt((x * 100) / y)}`,
          "Увеличьте делимое в 100 раз. Получится количество сотых.",
        ),
      );
      steps.push(
        step(
          "Верните масштаб",
          `${fmt((x * 100) / y)} ÷ 100 = ${fmt(xs[index])}`,
        ),
      );
    } else steps.push(...divide(x, y).steps);
    return {
      problem,
      check,
      ...lesson(
        "Пропущенный множитель",
        why,
        "Проверьте найденный множитель, подставив его в исходный пример.",
        steps,
      ),
    };
  }
  const plan = solve(op, values);
  return {
    problem,
    check,
    ...plan,
    method: "Пропущенное число",
    why,
    steps: [
      ...prefix,
      step(plan.method, `${inverse} = ?`, plan.why),
      ...plan.steps,
    ],
  };
}
