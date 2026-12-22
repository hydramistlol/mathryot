import "../practice-help.css";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";

/** Допустимые действия и данные, которые родитель передаёт окну подсказки. */
type Operation = "addition" | "subtraction" | "multiplication" | "division";

type PracticeHelpDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCloseAutoFocus: (event: Event) => void;
  operation: Operation;
  left: number;
  right: number;
  answer: number;
  terms?: number[];
  missingAddendIndex?: number;
};

type HintStep = {
  title: string;
  calculation: string;
  explanation?: string;
};

// Подписи и символы операций нужны для заголовка и формулы в подсказке.
const operationNames: Record<Operation, string> = {
  addition: "Сложение",
  subtraction: "Вычитание",
  multiplication: "Умножение",
  division: "Деление",
};

const operationSymbols: Record<Operation, string> = {
  addition: "+",
  subtraction: "−",
  multiplication: "×",
  division: "÷",
};

/**
 * Форматирует целое или дробное число по русским правилам записи.
 * Принимает число; возвращает строку с разделителями разрядов.
 */
function formatNumber(value: number) {
  return new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(value);
}

/**
 * Разбивает число на ненулевые разрядные слагаемые.
 * Принимает значение; возвращает, например, [300, 20, 4] для 324.
 */
function splitIntoPlaceValues(value: number) {
  const parts: number[] = [];
  let remaining = Math.abs(Math.trunc(value));
  let place = 1;

  while (remaining > 0) {
    const digit = remaining % 10;
    if (digit > 0) parts.unshift(digit * place);
    remaining = Math.floor(remaining / 10);
    place *= 10;
  }

  return parts;
}

/** Возвращает название разряда числа для заголовка шага. */
function placeName(value: number) {
  const digits = String(Math.abs(value)).length;
  if (digits === 1) return "единицы";
  if (digits === 2) return "десятки";
  if (digits === 3) return "сотни";
  return "тысячи";
}

/** Возвращает форму названия разряда для текста объяснения. */
function placeInSentence(value: number) {
  const digits = String(Math.abs(value)).length;
  if (digits === 1) return "единиц";
  if (digits === 2) return "десятков";
  if (digits === 3) return "сотен";
  return "тысяч";
}

/**
 * Описывает количество десятков, сотен или единиц с правильной русской формой слова.
 * Принимает разрядное значение; возвращает краткую подпись для объяснения шага.
 */
function countedPlace(value: number) {
  const place = 10 ** (String(Math.abs(value)).length - 1);
  const count = Math.abs(value) / place;
  const digits = String(Math.abs(value)).length;
  const forms = digits === 1
    ? ["единица", "единицы", "единиц"]
    : digits === 2
      ? ["десяток", "десятка", "десятков"]
      : digits === 3
        ? ["сотня", "сотни", "сотен"]
        : digits === 4
          ? ["тысяча", "тысячи", "тысяч"]
          : ["десяток тысяч", "десятка тысяч", "десятков тысяч"];
  const lastTwo = count % 100;
  const lastDigit = count % 10;
  const form = lastTwo >= 11 && lastTwo <= 14
    ? forms[2]
    : lastDigit === 1
      ? forms[0]
      : lastDigit >= 2 && lastDigit <= 4
        ? forms[1]
        : forms[2];

  return `${formatNumber(count)} ${form}`;
}

/**
 * Пошагово складывает два числа, включая пояснение переносов.
 * Принимает два слагаемых; возвращает список вычислений и текстовых объяснений.
 */
function buildAdditionSteps(left: number, right: number): HintStep[] {
  const parts = splitIntoPlaceValues(right);
  let total = left;

  return parts.map((part, index) => {
    const previous = total;
    total += part;
    const place = 10 ** (String(part).length - 1);
    const currentDigit = Math.floor(previous / place) % 10;
    const addedDigit = part / place;
    const digitSum = currentDigit + addedDigit;
    const digitLabel = place === 1 ? "единиц" : place === 10 ? "десятков" : place === 100 ? "сотен" : "тысяч";
    const carriedPlace = countedPlace(Math.floor(digitSum / 10) * place * 10);
    const remainderPlace = digitSum % 10 === 0 ? `0 ${digitLabel}` : countedPlace((digitSum % 10) * place);
    const carryExplanation = digitSum > 9
      ? `В этом разряде ${currentDigit} + ${addedDigit} = ${digitSum} ${digitLabel}: это ${carriedPlace} и ${remainderPlace}. Переносим ${carriedPlace} в следующий разряд.`
      : `В разряде ${placeInSentence(part)} складываем ${currentDigit} + ${addedDigit} = ${digitSum}.`;
    const explanation = left >= 10 || right >= 10
      ? [
          index === 0 && parts.length > 1
            ? `Разложили ${formatNumber(right)} на ${parts.map(formatNumber).join(" + ")}.`
            : "",
          `${formatNumber(part)} — это ${countedPlace(part)}.`,
          carryExplanation,
        ].filter(Boolean).join(" ")
      : undefined;

    return {
      title: parts.length === 1 ? "Сложите числа" : `Прибавьте ${placeName(part)}`,
      calculation: `${formatNumber(previous)} + ${formatNumber(part)} = ${formatNumber(total)}`,
      explanation,
    };
  });
}

/**
 * Строит подсказку для суммы или поиска пропущенного слагаемого.
 * Принимает слагаемые и необязательный индекс пропуска; возвращает шаги решения.
 */
function buildAdditionProblemSteps(terms: number[], missingAddendIndex?: number): HintStep[] {
  if (missingAddendIndex !== undefined) {
    const total = terms.reduce((sum, term) => sum + term, 0);
    const knownTerms = terms.filter((_, index) => index !== missingAddendIndex);
    const knownTotal = knownTerms.reduce((sum, term) => sum + term, 0);
    return [
      {
        title: "Найдите известную часть",
        calculation: `${knownTerms.map(formatNumber).join(" + ")} = ${formatNumber(knownTotal)}`,
        explanation: knownTerms.length > 1
          ? "Сначала сложите все числа, которые уже указаны в примере."
          : "В этом примере одно слагаемое уже известно.",
      },
      {
        title: "Найдите пропущенное число",
        calculation: `${formatNumber(total)} − ${formatNumber(knownTotal)} = ${formatNumber(terms[missingAddendIndex])}`,
        explanation: "Из общей суммы вычтите известное слагаемое.",
      },
      {
        title: "Проверьте сложением",
        calculation: `${formatNumber(knownTotal)} + ${formatNumber(terms[missingAddendIndex])} = ${formatNumber(total)}`,
        explanation: "Известная часть и пропущенное число должны дать указанную сумму.",
      },
    ];
  }

  if (terms.length <= 2) return buildAdditionSteps(terms[0], terms[1]);

  const steps: HintStep[] = [];
  let total = terms[0];
  for (const term of terms.slice(1)) {
    steps.push(...buildAdditionSteps(total, term));
    total += term;
  }
  return steps;
}

/**
 * Разбивает вычитание на удобные круглые числа и остаток.
 * Принимает уменьшаемое и вычитаемое; возвращает последовательность шагов.
 */
function buildSubtractionSteps(left: number, right: number): HintStep[] {
  const place = 10 ** Math.max(0, String(Math.trunc(right)).length - 1);
  const roundedUp = Math.ceil(right / place) * place;
  const isMultiDigit = left >= 10 || right >= 10;

  if (roundedUp === right) {
    return [{
      title: "Вычтите числа",
      calculation: `${formatNumber(left)} − ${formatNumber(right)} = ${formatNumber(left - right)}`,
      explanation: isMultiDigit
        ? "Число круглое, поэтому вычитаем его напрямую. Проверяйте разряды справа налево."
        : undefined,
    }];
  }

  if (left >= roundedUp) {
    const difference = roundedUp - right;
    const intermediate = left - roundedUp;
    return [
      {
        title: "Сначала вычтите круглое число",
        calculation: `${formatNumber(left)} − ${formatNumber(roundedUp)} = ${formatNumber(intermediate)}`,
        explanation: isMultiDigit
          ? `Округлим ${formatNumber(right)} до ${formatNumber(roundedUp)}: круглое число вычитать проще.`
          : undefined,
      },
      {
        title: "Найдите, сколько вычли лишнего",
        calculation: `${formatNumber(roundedUp)} − ${formatNumber(right)} = ${formatNumber(difference)}`,
        explanation: isMultiDigit
          ? `Мы вычли ${formatNumber(roundedUp)}, а нужно было ${formatNumber(right)}. Разница между ними — ${formatNumber(difference)}.`
          : undefined,
      },
      {
        title: "Верните эту разницу",
        calculation: `${formatNumber(intermediate)} + ${formatNumber(difference)} = ${formatNumber(left - right)}`,
        explanation: isMultiDigit
          ? `Эти ${formatNumber(difference)} вычли лишними, поэтому прибавляем их обратно.`
          : undefined,
      },
    ];
  }

  const roundedDown = Math.floor(right / place) * place;
  const remainder = right - roundedDown;
  const intermediate = left - roundedDown;
  return [
    {
      title: "Вычтите ближайшее круглое число",
      calculation: `${formatNumber(left)} − ${formatNumber(roundedDown)} = ${formatNumber(intermediate)}`,
      explanation: isMultiDigit
        ? `${formatNumber(right)} = ${formatNumber(roundedDown)} + ${formatNumber(remainder)}. Сначала уберём сотни или десятки, затем оставшуюся часть.`
        : undefined,
    },
    {
      title: "Вычтите оставшуюся часть",
      calculation: `${formatNumber(intermediate)} − ${formatNumber(remainder)} = ${formatNumber(left - right)}`,
      explanation: isMultiDigit
        ? `Теперь вычтите оставшиеся ${formatNumber(remainder)}. Если при вычитании не хватает единиц разряда, займём один разряд слева.`
        : undefined,
    },
  ];
}

/**
 * Создаёт объяснение умножения для специальных множителей или разрядного разложения.
 * Принимает множители и ответ; возвращает подробные шаги вычисления.
 */
function buildMultiplicationSteps(left: number, right: number, answer: number): HintStep[] {
  if (right === 0.2 || right === 0.25 || right === 0.5) {
    const divisor = right === 0.2 ? 5 : right === 0.25 ? 4 : 2;
    const fraction = right === 0.2 ? "2/10 = 1/5" : right === 0.25 ? "1/4" : "1/2";
    return [{
      title: `Умножение на ${formatNumber(right)}`,
      calculation: `${formatNumber(left)} ÷ ${divisor} = ${formatNumber(answer)}`,
      explanation: `${formatNumber(right)} = ${fraction}. Поэтому умножить на это число — то же самое, что разделить на ${divisor}.`,
    }];
  }

  if (right === 11) {
    const timesTen = left * 10;
    return [
      {
        title: "Умножьте на 10",
        calculation: `${formatNumber(left)} × 10 = ${formatNumber(timesTen)}`,
        explanation: `11 = 10 + 1. Умножение на 10 сдвигает число на один разряд влево.`,
      },
      {
        title: "Прибавьте исходное число",
        calculation: `${formatNumber(timesTen)} + ${formatNumber(left)} = ${formatNumber(answer)}`,
        explanation: "Так мы добавляем к десяти исходным числам ещё одну такую же группу.",
      },
    ];
  }

  if (right === 50) {
    const timesHundred = left * 100;
    return [
      {
        title: "Умножьте на 100",
        calculation: `${formatNumber(left)} × 100 = ${formatNumber(timesHundred)}`,
        explanation: "50 — это половина от 100. Сначала найдём произведение на 100.",
      },
      {
        title: "Разделите результат пополам",
        calculation: `${formatNumber(timesHundred)} ÷ 2 = ${formatNumber(answer)}`,
        explanation: "Половина полученного произведения равна произведению на 50.",
      },
    ];
  }

  if (right === 75) {
    const timesThree = left * 3;
    const timesHundred = timesThree * 100;
    return [
      {
        title: "Сначала умножьте на 3",
        calculation: `${formatNumber(left)} × 3 = ${formatNumber(timesThree)}`,
        explanation: "75 = 3 × 25, а 25 — это четверть от 100. Поэтому сначала умножаем на 3.",
      },
      {
        title: "Умножьте результат на 100",
        calculation: `${formatNumber(timesThree)} × 100 = ${formatNumber(timesHundred)}`,
        explanation: "Так как 25 = 100 ÷ 4, сначала переводим произведение к расчёту через 100.",
      },
      {
        title: "Разделите на 4",
        calculation: `${formatNumber(timesHundred)} ÷ 4 = ${formatNumber(answer)}`,
        explanation: "Деление на 4 завершает замену умножения на 25: 25 = 100 ÷ 4.",
      },
    ];
  }

  if (right === 99) {
    const timesHundred = left * 100;
    return [
      {
        title: "Представьте 99 как 100 − 1",
        calculation: `${formatNumber(left)} × 100 = ${formatNumber(timesHundred)}`,
        explanation: "99 на единицу меньше 100, поэтому сначала умножим на круглое число.",
      },
      {
        title: "Вычтите исходное число",
        calculation: `${formatNumber(timesHundred)} − ${formatNumber(left)} = ${formatNumber(answer)}`,
        explanation: "Умножение на 100 добавило одну лишнюю группу исходного числа. Уберём её.",
      },
    ];
  }

  const splitLeft = String(Math.trunc(left)).length > String(Math.trunc(right)).length;
  const splitNumber = splitLeft ? left : right;
  const factor = splitLeft ? right : left;
  const parts = splitIntoPlaceValues(splitNumber);
  const partialProducts = parts.map((part) => ({ part, product: factor * part }));
  const steps: HintStep[] = partialProducts.map(({ part, product }) => {
    const place = 10 ** (String(part).length - 1);
    const count = part / place;
    const baseProduct = factor * count;
    const explanation = place === 1
      ? `${formatNumber(part)} — это ${count} ${count === 1 ? "единица" : "единиц"}. Умножаем на эту часть отдельно.`
      : `${formatNumber(part)} — это ${countedPlace(part)}. Сначала ${formatNumber(factor)} × ${count} = ${formatNumber(baseProduct)}, затем учитываем разряд ${placeInSentence(part)}: ${formatNumber(baseProduct)} × ${formatNumber(place)} = ${formatNumber(product)}.`;
    return {
      title: parts.length === 1 ? "Перемножьте числа" : `Умножьте на ${placeName(part)}`,
      calculation: `${formatNumber(factor)} × ${formatNumber(part)} = ${formatNumber(product)}`,
      explanation: left >= 10 || right >= 10 ? explanation : undefined,
    };
  });

  if (partialProducts.length > 1) {
    let total = partialProducts[0].product;
    for (const { product } of partialProducts.slice(1)) {
      const previous = total;
      total += product;
      steps.push({
        title: "Сложите полученные части",
        calculation: `${formatNumber(previous)} + ${formatNumber(product)} = ${formatNumber(total)}`,
        explanation: "Складываем частичные произведения — вместе они дают исходный пример.",
      });
    }
  }

  return steps.length > 0
    ? steps
    : [{ title: "Перемножьте числа", calculation: `${formatNumber(left)} × ${formatNumber(right)} = ${formatNumber(answer)}` }];
}

/**
 * Показывает деление через разряды частного и проверку остатка.
 * Принимает делимое, делитель и частное; возвращает список шагов решения.
 */
function buildDivisionSteps(left: number, right: number, answer: number): HintStep[] {
  if (!Number.isInteger(answer)) {
    return [{
      title: "Проверьте деление умножением",
      calculation: `${formatNumber(answer)} × ${formatNumber(right)} = ${formatNumber(left)}`,
    }];
  }

  const parts = splitIntoPlaceValues(answer);
  if (parts.length === 0) {
    return [{ title: "Частное равно нулю", calculation: `${formatNumber(left)} ÷ ${formatNumber(right)} = 0` }];
  }

  let remaining = left;
  const steps: HintStep[] = [];

  for (const [index, part] of parts.entries()) {
    const product = right * part;
    const remainder = remaining - product;
    steps.push({
      title: `Найдите ${placeName(part)} частного`,
      calculation: `${formatNumber(right)} × ${formatNumber(part)} = ${formatNumber(product)}`,
      explanation: parts.length === 1
        ? `Подберите число, на которое нужно умножить делитель ${formatNumber(right)}, чтобы получить делимое ${formatNumber(left)}.`
        : index === 0
          ? `Начинаем с крупных разрядов частного: ${formatNumber(part)} — это ${countedPlace(part)}. Проверяем эту часть умножением на делитель.`
          : `После предыдущего шага осталось ${formatNumber(remaining)}. Здесь делитель помещается ещё на ${formatNumber(part)}. Учитываем разряд ${placeName(part)}.`,
    });
    steps.push({
      title: "Вычтите найденную часть",
      calculation: `${formatNumber(remaining)} − ${formatNumber(product)} = ${formatNumber(remainder)}`,
      explanation: remainder === 0
        ? "Остаток равен нулю — деление завершено."
        : `Осталось ${formatNumber(remainder)}. Продолжайте делить остаток на тот же делитель.`,
    });
    remaining = remainder;
  }

  if (parts.length > 1) {
    steps.push({
      title: "Сложите части частного",
      calculation: `${parts.map(formatNumber).join(" + ")} = ${formatNumber(answer)}`,
      explanation: "Сложите найденные сотни, десятки и единицы — это полное частное.",
    });
  }

  return steps;
}

/**
 * Направляет пример в алгоритм подсказки нужной операции.
 * Принимает действие, числа и параметры сложения; возвращает набор шагов.
 */
function getSteps(
  operation: Operation,
  left: number,
  right: number,
  answer: number,
  terms?: number[],
  missingAddendIndex?: number,
) {
  switch (operation) {
    case "addition":
      return buildAdditionProblemSteps(terms ?? [left, right], missingAddendIndex);
    case "subtraction": {
      if (missingAddendIndex !== undefined && terms) {
        const difference = terms.slice(1).reduce((total, term) => total - term, left);
        const known = terms.filter((_, index) => index > 0 && index !== missingAddendIndex);
        const expression = missingAddendIndex === 0
          ? [difference, ...known].map(formatNumber).join(" + ")
          : [left, ...known, difference].map(formatNumber).join(" − ");
        return [{ title: "Найдите пропущенное число", calculation: `${expression} = ${formatNumber(answer)}` }];
      }
      if (!terms || terms.length < 3) return buildSubtractionSteps(left, right);
      const intermediate = left - right;
      return [...buildSubtractionSteps(left, right), ...buildSubtractionSteps(intermediate, terms[2])];
    }
    case "multiplication":
      return buildMultiplicationSteps(left, right, answer);
    case "division":
      return buildDivisionSteps(left, right, answer);
  }
}

/**
 * Подбирает короткое вводное объяснение метода решения.
 * Принимает параметры примера; возвращает пояснение перед пошаговым списком.
 */
function getMethodDescription(
  operation: Operation,
  left: number,
  right: number,
  answer: number,
  terms?: number[],
  missingAddendIndex?: number,
) {
  const isMultiDigit = left >= 10 || right >= 10;

  switch (operation) {
    case "addition": {
      if (missingAddendIndex !== undefined) {
        return "Чтобы найти пропущенное слагаемое, вычтите известную часть из общей суммы.";
      }
      if ((terms?.length ?? 0) > 2) {
        return "Складывайте числа по очереди: после каждого шага получится промежуточная сумма.";
      }
      const parts = splitIntoPlaceValues(right);
      return isMultiDigit && parts.length > 1
        ? `Разложим ${formatNumber(right)} на ${parts.map(formatNumber).join(" + ")}. Прибавим каждую часть по разрядам и перенесём единицу, если сумма разряда больше 9.`
        : isMultiDigit
          ? "Складываем по разрядам: сначала единицы, затем десятки и сотни. Если в разряде получилось больше 9, переносим десяток дальше."
          : "Сложите числа и проверьте, что получили нужный результат.";
    }
    case "subtraction": {
      if (missingAddendIndex === 0) return "Прибавьте к разности все вычитаемые.";
      if (missingAddendIndex !== undefined) return "Вычтите из первого числа остальные известные числа и разность.";
      if ((terms?.length ?? 0) > 2) return "Вычитайте числа по очереди слева направо.";
      const place = 10 ** Math.max(0, String(Math.trunc(right)).length - 1);
      const roundedUp = Math.ceil(right / place) * place;
      return !isMultiDigit
        ? "Вычтите числа и проверьте результат сложением."
        : roundedUp === right
          ? "Круглое число удобно вычитать по разрядам — от единиц к сотням."
          : left >= roundedUp
            ? `Вычтем круглое число ${formatNumber(roundedUp)}, а затем вернём разницу между ним и ${formatNumber(right)}.`
            : `Разложим ${formatNumber(right)} на ${formatNumber(Math.floor(right / place) * place)} и оставшуюся часть. Вычтем их по очереди.`;
    }
    case "multiplication": {
      if (right === 0.2) return "0,2 = 1/5. Умножить на 0,2 — значит разделить число на 5.";
      if (right === 0.25) return "0,25 = 1/4. Умножить на 0,25 — значит найти четверть числа.";
      if (right === 0.5) return "0,5 = 1/2. Умножить на 0,5 — значит найти половину числа.";
      if (right === 11) return "11 = 10 + 1: умножьте число на 10 и прибавьте его ещё один раз.";
      if (right === 50) return "50 — это половина от 100: умножьте на 100 и разделите результат на 2.";
      if (right === 75) return "75 = 3 × 100 ÷ 4: умножьте на 3, затем на 100 и разделите на 4.";
      if (right === 99) return "99 = 100 − 1: умножьте на 100 и вычтите исходное число.";
      const splitLeft = String(Math.trunc(left)).length > String(Math.trunc(right)).length;
      const splitNumber = splitLeft ? left : right;
      const factor = splitLeft ? right : left;
      const parts = splitIntoPlaceValues(splitNumber);
      return parts.length > 1
        ? `Разложим ${formatNumber(splitNumber)} на ${parts.map(formatNumber).join(" + ")}, умножим каждую часть на ${formatNumber(factor)} и сложим частичные произведения.`
        : isMultiDigit
          ? `Умножим ${formatNumber(left)} на ${formatNumber(right)}. Проверьте вычисление по разрядам и переносам.`
          : "Умножьте числа и проверьте результат обратным действием.";
    }
    case "division": {
      const parts = splitIntoPlaceValues(answer);
      return parts.length > 1
        ? `Разложим частное ${formatNumber(answer)} на ${parts.map(formatNumber).join(" + ")}. Найдём каждую часть умножением на делитель, затем проверим остаток.`
        : "Найдите число, которое при умножении на делитель даст делимое.";
    }
  }
}

/**
 * Отображает модальное окно с объяснением текущего примера.
 * Получает операцию, числа, ответ и состояние открытия от родителя;
 * возвращает диалог с формулой, шагами и итоговым ответом.
 */
export default function PracticeHelpDialog({
  open,
  onOpenChange,
  onCloseAutoFocus,
  operation,
  left,
  right,
  answer,
  terms,
  missingAddendIndex,
}: PracticeHelpDialogProps) {
  const symbol = operationSymbols[operation];
  const shownTerms = terms ?? [left, right];
  const shownTotal = operation === "addition"
    ? shownTerms.reduce((sum, term) => sum + term, 0)
    : operation === "subtraction"
      ? shownTerms.slice(1).reduce((difference, term) => difference - term, left)
      : operation === "multiplication" ? Math.round(left * right * 100) / 100 : left / right;
  const isMissingProductOperand = missingAddendIndex !== undefined &&
    (operation === "multiplication" || operation === "division");
  const inverseExpression = operation === "multiplication"
    ? `${formatNumber(shownTotal)} ÷ ${formatNumber(missingAddendIndex === 0 ? right : left)}`
    : missingAddendIndex === 0
      ? `${formatNumber(shownTotal)} × ${formatNumber(right)}`
      : `${formatNumber(left)} ÷ ${formatNumber(shownTotal)}`;
  const steps = isMissingProductOperand
    ? [{ title: "Найдите пропущенное число", calculation: `${inverseExpression} = ${formatNumber(answer)}` }]
    : getSteps(operation, left, right, answer, terms, missingAddendIndex);
  const methodDescription = isMissingProductOperand
    ? operation === "multiplication"
      ? "Разделите произведение на известный множитель."
      : missingAddendIndex === 0 ? "Умножьте частное на делитель." : "Разделите делимое на частное."
    : getMethodDescription(operation, left, right, answer, terms, missingAddendIndex);
  const shownExpression = shownTerms.map((term, index) =>
    index === missingAddendIndex ? "?" : formatNumber(term),
  ).join(` ${symbol} `);
  const shownProblem = missingAddendIndex === undefined ? shownExpression : `${shownExpression} = ${formatNumber(shownTotal)}`;
  const solvedProblem = `${shownTerms.map(formatNumber).join(` ${symbol} `)} = ${formatNumber(shownTotal)}`;

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="practice-help-overlay" />
        <Dialog.Content
          onCloseAutoFocus={onCloseAutoFocus}
          className="practice-help-dialog"
          id="active-practice-help"
          aria-describedby="practice-help-description"
        >
          <header className="practice-help-header">
            <div className="practice-help-heading">
              <span className="practice-help-icon" aria-hidden="true">{operationSymbols[operation]}</span>
              <div>
                <p className="practice-help-eyebrow">{operationNames[operation]} · ПО ШАГАМ</p>
                <Dialog.Title className="practice-help-title">Как решить пример</Dialog.Title>
              </div>
            </div>
            <Dialog.Close asChild>
              <button className="practice-help-close" type="button" aria-label="Закрыть подсказку">
                <X size={19} aria-hidden="true" />
              </button>
            </Dialog.Close>
          </header>

          <div className={`practice-help-problem ${operation === "addition" ? "is-addition" : ""}`}>
            <span>Разберём этот пример</span>
            <strong>{shownProblem}</strong>
          </div>

          <Dialog.Description className="practice-help-description" id="practice-help-description">
            {methodDescription}
          </Dialog.Description>

          <ol className="practice-help-steps">
            {steps.map((step, index) => (
              <li className="practice-help-step" key={`${step.title}-${step.calculation}`}>
                <span className="practice-help-step-number" aria-hidden="true">{index + 1}</span>
                <span className="practice-help-step-copy">
                  <span className="practice-help-step-title">{step.title}</span>
                  <strong className="practice-help-calculation">{step.calculation}</strong>
                  {step.explanation && (
                    <span className="practice-help-step-explanation">{step.explanation}</span>
                  )}
                </span>
              </li>
            ))}
          </ol>

          <div className={`practice-help-answer ${operation === "addition" ? "is-addition" : ""}`}>
            <span>Правильный ответ</span>
            <strong>{solvedProblem}</strong>
          </div>

          <p className="practice-help-note">
            Подсказка приостанавливает занятие. Верный ответ с подсказкой не повышает точность и сложность. Для подтверждения ответа нажмите Ответить<span className="keyboard-alternative"> или <kbd>Enter</kbd></span>. Для пропуска нажмите Пропустить.
          </p>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
