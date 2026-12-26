import { useId, useRef, useState, type ReactNode } from "react";
import { ArrowRight, Check, CodeXml, RotateCcw } from "lucide-react";
import { Button } from "./ui/button";
import { LessonIntro } from "./lesson-intro";
import { ResultCompanion } from "./companion";
import { languageNames, skillById } from "./skills";
import styles from "./technical.module.css";
import { useLocale } from "./locale";
import { exerciseCopy, previewLabels, type PreviewLabels } from "@/lib/exercise-i18n";

type Props = {
  skill: "dsa" | "aiml";
  language: string;
  lesson: number;
  onPass?: () => void;
  onMistake?: () => void;
  onComplete: () => void;
};

type Language = "c" | "cpp" | "java" | "python";
type Choice = { code: string; explanation: string; correct?: boolean };
type Exercise = {
  prompt: string;
  topic: string;
  snippet: string;
  question: string;
  choices: Choice[];
  preview: (choice: number | null, ui: PreviewLabels) => ReactNode;
};

function Shelf({
  values,
  active,
  caption,
}: {
  values: number[];
  active: number[];
  caption: string;
}) {
  const { locale } = useLocale();
  return (
    <figure>
      <ol className={styles.cells} aria-label={previewLabels(locale).stock}>
        {values.map((value, index) => (
          <li key={index} data-active={active.includes(index)}>
            <span>{value}</span>
            <small>[{index}]</small>
          </li>
        ))}
      </ol>
      <figcaption>{caption}</figcaption>
    </figure>
  );
}

const stock = [8, 5, 13, 21, 3];
const sorted = [...stock].sort((a, b) => a - b);

function arrayCode(lang: Language, numbers: number[], name = "stock") {
  const values = numbers.join(", ");
  return {
    c: "int " + name + "[] = {" + values + "};",
    cpp:
      "std::array<int, " +
      numbers.length +
      "> " +
      name +
      " =\n    {" +
      values +
      "};",
    java: "int[] " + name + " = {" + values + "};",
    python: name + " = [" + values + "]",
  }[lang];
}

function stockTotals(lang: Language, list: string, size: string): Exercise[] {
  const python = lang === "python";
  const prefix = stock.reduce<number[]>(
    (totals, n) => {
      totals.push(totals[totals.length - 1] + n);
      return totals;
    },
    [0],
  );
  const declaration = arrayCode(lang, prefix, "prefix");
  const assignment = python ? "total = ___" : "int total = ___;";
  const running = prefix.slice(1);

  return [
    {
      topic: "Running totals",
      prompt:
        "Walk along the shelves, keeping a count of every item you’ve seen. Start at zero and update the count once per shelf.",
      snippet:
        list +
        (python
          ? "total = 0\nfor i in range(len(stock)):\n    total = ___"
          : "int total = 0;\nfor (int i = 0; i < " +
            size +
            "; i++) {\n    total = ___;\n}"),
      question: "How do you keep the previous count?",
      choices: [
        {
          code: "stock[i]",
          explanation:
            "This replaces your count with each new shelf. By the end, only the last 3 items remain in your total.",
        },
        {
          code: "total + stock[i]",
          correct: true,
          explanation:
            "Each step keeps the previous count and adds one shelf. After 8 and 5 you have 13. After all five shelves you have 50.",
        },
        {
          code: "total - stock[i]",
          explanation:
            "The first update takes the count from zero to −8. Each shelf adds items to the count, so check the sign.",
        },
      ],
      preview: (choice, ui) => {
        const counts =
          choice === null
            ? null
            : [stock, running, running.map((n) => -n)][choice];
        return (
          <figure>
            <table className={styles.trace}>
              <caption className="sr-only">
                {ui.running}
              </caption>
              <tbody>
                <tr>
                  <th scope="row">{ui.shelf}</th>
                  {stock.map((n, i) => (
                    <td key={i}>{n}</td>
                  ))}
                </tr>
                <tr>
                  <th scope="row">{ui.total}</th>
                  {stock.map((_, i) => (
                    <td key={i}>{counts?.[i] ?? "?"}</td>
                  ))}
                </tr>
              </tbody>
            </table>
            <figcaption>
              {counts
                ? ui.final + " · " + counts[counts.length - 1]
                : ui.left}
            </figcaption>
          </figure>
        );
      },
    },
    {
      topic: "Range sums",
      prompt:
        "Count the items at indices 1 through 3, including both ends. Each prefix entry counts all shelves before that index.",
      snippet: declaration + "\n" + assignment,
      question: "Which difference covers exactly those shelves?",
      choices: [
        {
          code: "prefix[3] - prefix[1]",
          explanation:
            "The total at position 3 stops before shelf index 3. That leaves out its 21 items.",
        },
        {
          code: "prefix[4] - prefix[0]",
          explanation:
            "Subtracting zero keeps the first shelf’s 8 items. Remove everything before index 1.",
        },
        {
          code: "prefix[4] - prefix[1]",
          correct: true,
          explanation:
            "The first four shelves hold 47 items. Remove the first shelf’s 8 and you have 39 across indices 1 to 3.",
        },
      ],
      preview: (choice, ui) => {
        const [start, end] =
          choice === null
            ? [1, 4]
            : [
                [1, 3],
                [0, 4],
                [1, 4],
              ][choice];
        return (
          <Shelf
            values={stock}
            active={stock.map((_, i) => i).filter((i) => i >= start && i < end)}
            caption={
              choice === null
                ? ui.requested
                : prefix[end] +
                  " − " +
                  prefix[start] +
                  " = " +
                  (prefix[end] - prefix[start])
            }
          />
        );
      },
    },
    {
      topic: "Sliding window",
      prompt:
        "Indices 1 to 3 hold 39 items. Move one shelf right to count indices 2 to 4. Reuse the previous total.",
      snippet:
        list +
        (python ? "total = 39\ntotal = ___" : "int total = 39;\ntotal = ___;"),
      question: "What changes when the window moves?",
      choices: [
        {
          code: "total - stock[1] + stock[4]",
          correct: true,
          explanation:
            "Remove the 5 items leaving at index 1 and add the 3 arriving at index 4. The new total is 37, with no need to recount the middle shelves.",
        },
        {
          code: "total + stock[4]",
          explanation:
            "This covers four shelves. One shelf needs to leave the window when the new one enters.",
        },
        {
          code: "total - stock[2] + stock[4]",
          explanation:
            "Index 2 belongs to both windows. Remove the old window’s leftmost shelf instead.",
        },
      ],
      preview: (choice, ui) => {
        const active =
          choice === null
            ? [1, 2, 3]
            : [
                [2, 3, 4],
                [1, 2, 3, 4],
                [1, 3, 4],
              ][choice];
        const total = active.reduce((sum, i) => sum + stock[i], 0);
        return (
          <Shelf
            values={stock}
            active={active}
            caption={
              (choice === null ? ui.start : ui.newTotal) + " · " +
              total
            }
          />
        );
      },
    },
  ];
}

function dsa(lang: Language): Exercise[] {
  const python = lang === "python";
  const print = {
    c: 'printf("%d", ___);',
    cpp: "std::cout << ___;",
    java: "System.out.println(___);",
    python: "print(___)",
  }[lang];
  const size = {
    c: "5",
    cpp: "stock.size()",
    java: "stock.length",
    python: "len(stock)",
  }[lang];
  const list = arrayCode(lang, stock) + "\n";
  const compare = python ? "count" : "stock[i]";
  const midpoint = Math.floor((sorted.length - 1) / 2);

  return [
    {
      prompt:
        "Each shelf has a stock count. Print the count on the third shelf without changing any values.",
      topic: "Array access",
      snippet: list + print,
      question: "Which expression reads the third shelf?",
      choices: [
        {
          code: "stock[3]",
          explanation:
            "Index 3 reads 21 from the fourth shelf. Count again, starting at index 0.",
        },
        {
          code: "stock[2]",
          correct: true,
          explanation:
            "The first index is 0. Counting 0, 1, 2 takes you to the third shelf, which holds 13 items.",
        },
        {
          code: "stock[1]",
          explanation:
            "Index 1 reads 5 from the second shelf. Move one position to the right.",
        },
      ],
      preview: (choice, ui) => {
        const index = choice === null ? null : [3, 2, 1][choice];
        return (
          <Shelf
            values={stock}
            active={index === null ? [] : [index]}
            caption={
              index === null
                ? ui.indices
                : ui.printed + " · " + stock[index]
            }
          />
        );
      },
    },
    {
      prompt:
        "Look for the first shelf with exactly 5 items. A linear search visits each shelf from left to right.",
      topic: "Linear search",
      snippet:
        list +
        (python
          ? "found = -1\nfor i, count in enumerate(stock):\n    if ___:\n        found = i\n        break"
          : "int found = -1;\nfor (int i = 0; i < " +
            size +
            "; i++) {\n    if (___) {\n        found = i;\n        break;\n    }\n}"),
      question: "When should the loop stop?",
      choices: [
        {
          code: compare + " < 5",
          explanation:
            "This skips the exact match and stops at 3. Choose a comparison that accepts 5 itself.",
        },
        {
          code: compare + " > 5",
          explanation:
            "The first shelf holds 8. It passes this check, so the loop stops too early.",
        },
        {
          code: compare + " == 5",
          correct: true,
          explanation:
            "The loop skips 8, finds 5 at index 1 and stops. Without a match, found would stay at −1.",
        },
      ],
      preview: (choice, ui) => {
        const index = choice === null ? null : [4, 0, 1][choice];
        return (
          <Shelf
            values={stock}
            active={index === null ? [] : [index]}
            caption={
              index === null
                ? ui.stop
                : ui.stopped + " " + index + " · " + stock[index] + " " + ui.items
            }
          />
        );
      },
    },
    {
      prompt:
        "Stock counts are now sorted. Binary search starts in the middle. Keep only the positions where 13 could still be.",
      topic: "Binary search",
      snippet:
        arrayCode(lang, sorted) +
        "\n" +
        (python
          ? "low, high = 0, len(stock) - 1\nmid = low + (high - low) // 2\nif stock[mid] < 13:\n    ___"
          : "int low = 0, high = " +
            size +
            " - 1;\nint mid = low + (high - low) / 2;\nif (stock[mid] < 13) {\n    ___;\n}"),
      question: "How should the search range change?",
      choices: [
        {
          code: "low = mid + 1",
          correct: true,
          explanation:
            "The middle value is 8. Every value through index 2 is too small. The next search covers indices 3 and 4.",
        },
        {
          code: "high = mid - 1",
          explanation:
            "That keeps 3 and 5. Both are smaller than 8, so the search loses the target.",
        },
        {
          code: "low = mid",
          explanation:
            "This keeps index 2 even though you already checked it. Repeating a midpoint can stall a search.",
        },
      ],
      preview: (choice, ui) => (
        <Shelf
          values={sorted}
          active={
            choice === null
              ? [midpoint]
              : [
                  [3, 4],
                  [0, 1],
                  [2, 3, 4],
                ][choice]
          }
          caption={
            choice === null
              ? ui.middle
              : ui.remaining + " · " + (ui === previewLabels("en")
                  ? ["3 to 4", "0 to 1", "2 to 4"]
                  : ["3–4", "0–1", "2–4"])[choice]
          }
        />
      ),
    },
    ...stockTotals(lang, list, size),
  ];
}

// A single batch for lessons 4–6. Each metric answers a different question
// about the same two correct alerts, one false alert and two misses.
const results = [1, 0, 1, 1, 0, 1];
const alerts = [1, 1, 0, 0, 0, 1];
const batch =
  "actual = [" + results.join(", ") + "]\npred = [" + alerts.join(", ") + "]\n";
const hits = results.filter((value, i) => value && alerts[i]).length;
const denominators = {
  "hits / sum(actual)": results.filter(Boolean).length,
  "hits / sum(pred)": alerts.filter(Boolean).length,
  "hits / len(actual)": results.length,
};

function ratePreview(formula: keyof typeof denominators | null, ui: PreviewLabels) {
  const count = formula ? denominators[formula] : null;
  return (
    <figure>
      <dl className={styles.metric}>
        <div>
          <dt>{ui.alerts}</dt>
          <dd>{denominators["hits / sum(pred)"]}</dd>
        </div>
        <div>
          <dt>{ui.late}</dt>
          <dd>{denominators["hits / sum(actual)"]}</dd>
        </div>
        <div>
          <dt>{ui.hits}</dt>
          <dd>{hits}</dd>
        </div>
      </dl>
      <figcaption>
        {count === null
          ? ui.compare
          : hits +
            (ui === previewLabels("en") ? " out of " : " / ") +
            count +
            " · " +
            Math.round((1000 * hits) / count) / 10 +
            "%"}
      </figcaption>
    </figure>
  );
}

function rateLesson(metric: "precision" | "recall"): Exercise {
  const precision = metric === "precision";
  const choices = [
    {
      code: "hits / sum(actual)",
      correct: !precision,
      explanation: precision
        ? "That divides by all four late orders, including two that had no alert. Precision starts with the warnings the model sent."
        : "Four orders arrived late. The model warned you about two of them, so recall is 50%. The other two delays were missed.",
    },
    {
      code: "hits / sum(pred)",
      correct: precision,
      explanation: precision
        ? "Two of the three alerts correctly predicted a late delivery. Precision is about 66.7%. One warning was a false alarm."
        : "This measures precision. To find missed delays, start with every order that really arrived late, even if the model stayed quiet.",
    },
    {
      code: "hits / len(actual)",
      explanation:
        "This divides by all six orders. Narrow the group to " +
        (precision
          ? "orders that triggered a warning."
          : "orders that actually arrived late."),
    },
  ] as const;
  return {
    topic: precision ? "Alert precision" : "Delivery recall",
    prompt: precision
      ? "Of all the warnings sent, how many were right? A hit means the model sent a warning and the order arrived late."
      : "Now focus on missed delays. Of the orders that actually arrived late, what share triggered a warning?",
    snippet:
      batch +
      "pairs = zip(actual, pred)\nhits = sum(a == p == 1 for a, p in pairs)\n" +
      metric +
      " = ___",
    question: precision
      ? "How do you measure precision?"
      : "How do you measure recall?",
    choices: [...choices],
    preview: (choice, ui) =>
      ratePreview(choice === null ? null : choices[choice].code, ui),
  };
}

const alertLesson: Exercise = {
  topic: "False positives",
  prompt:
    "An alert predicts a late order. A false alarm is a warning for an order that arrived on time. In each list, 1 means late and 0 means on time.",
  snippet:
    batch +
    "pairs = zip(actual, pred)\nfalse_alarms = sum(\n    ___\n    for a, p in pairs\n)",
  question: "Which condition finds a false alarm?",
  choices: [
    {
      code: "a == 1 and p == 0",
      explanation:
        "Those two orders were late and received no alert. A false alarm happens when the customer gets an unnecessary warning.",
    },
    {
      code: "a == 1 and p == 1",
      explanation:
        "These warnings were correct. For a false alarm the model predicts a delay, but the order arrives on time.",
    },
    {
      code: "a == 0 and p == 1",
      correct: true,
      explanation:
        "Order 2 received a warning but arrived on time. That makes it the only false alarm in this batch.",
    },
  ],
  preview: (choice, ui) => {
    const matches = results.map((a, i) => {
      const p = alerts[i];
      return (
        choice !== null &&
        [a === 1 && p === 0, a === 1 && p === 1, a === 0 && p === 1][choice]
      );
    });
    return (
      <figure>
        <table className={styles.data}>
          <caption className="sr-only">{ui.outcomes}</caption>
          <thead>
            <tr>
              <th>{ui.order}</th>
              <th>{ui.actual} (a)</th>
              <th>{ui === previewLabels("en") ? "Alert" : ui.alerts} (p)</th>
            </tr>
          </thead>
          <tbody>
            {results.map((a, i) => (
              <tr key={i} data-active={matches[i]}>
                <th scope="row">{i + 1}</th>
                <td>{a}</td>
                <td>{alerts[i]}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <figcaption>
          {choice === null
            ? ui.pairs
            : ui.count + " · " +
              matches.filter(Boolean).length +
              "  |  " + ui.matching + " · " +
              results
                .map((_, i) => "#" + (i + 1))
                .filter((_, i) => matches[i])
                .join(", ")}
        </figcaption>
      </figure>
    );
  },
};

const actual = [1, 1, 1, 0];
const predicted = [1, 0, 1, 0];

const ml: Exercise[] = [
  {
    prompt:
      "Predict whether an order arrives late. The model learns from distance in kilometres and item count.",
    topic: "Features and labels",
    snippet: 'X = orders[["km", "items"]]\ny = ___',
    question: "Which column gives the outcome to predict?",
    choices: [
      {
        code: 'orders["items"]',
        explanation:
          "Item count is known when an order is placed. It already belongs to the input features in X.",
      },
      {
        code: 'orders["km"]',
        explanation:
          "Distance is a feature the model uses. Look for the outcome recorded after delivery.",
      },
      {
        code: 'orders["late"]',
        correct: true,
        explanation:
          "The late column gives the actual outcome for each order. The model uses km and items to predict that label.",
      },
    ],
    preview: (choice, ui) => {
      const column = choice === null ? -1 : [1, 0, 2][choice];
      return (
        <figure>
          <table className={styles.data}>
            <caption className="sr-only">{ui.past}</caption>
            <thead>
              <tr>
                {["km", "items", "late"].map((name, i) => (
                  <th key={name} scope="col" data-active={column === i}>
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[
                [3, 2, 0],
                [12, 1, 1],
                [5, 4, 0],
              ].map((row, r) => (
                <tr key={r}>
                  {row.map((n, c) => (
                    <td key={c} data-active={column === c}>
                      {n}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <figcaption>{ui.onTime}</figcaption>
        </figure>
      );
    },
  },
  {
    prompt:
      "You have 100 past orders. Use 80 to train the model and reserve the rest to test it on unseen orders.",
    topic: "Train and test sets",
    snippet:
      "from sklearn.model_selection import (\n    train_test_split,\n)\ntrain, test = train_test_split(\n    orders, ___,\n    random_state=42\n)",
    question: "Which setting holds out 20 orders?",
    choices: [
      {
        code: "test_size=0.20",
        correct: true,
        explanation:
          "20% of 100 gives 20 test orders. Train on the other 80 and keep the test orders out of training.",
      },
      {
        code: "test_size=0.80",
        explanation:
          "This reserves 80 orders for testing. The setting controls the test share, so only 20 would be left to train on.",
      },
      {
        code: "test_size=0.02",
        explanation: "0.02 means 2%, which reserves just 2 of the 100 orders.",
      },
    ],
    preview: (choice, ui) => {
      const test = choice === null ? null : [20, 80, 2][choice];
      return (
        <figure>
          <div className={styles.split} aria-hidden>
            {test !== null && <span style={{ width: test + "%" }} />}
          </div>
          <figcaption>
            {test === null
              ? ui.split
              : 100 - test + " " + ui.training + " · " + test + " " + ui.test}
          </figcaption>
        </figure>
      );
    },
  },
  {
    prompt:
      "Compare four predictions with the actual deliveries. Accuracy is the fraction of all predictions that were correct.",
    topic: "Model evaluation",
    snippet:
      "actual = [1, 1, 1, 0]\npred = [1, 0, 1, 0]\npairs = zip(actual, pred)\ncorrect = sum(a == p for a, p in pairs)\naccuracy = ___",
    question: "How should you calculate accuracy?",
    choices: [
      {
        code: "sum(pred) / len(actual)",
        explanation:
          "This counts the two predictions of a late delivery. A correct on-time prediction counts too.",
      },
      {
        code: "correct / len(actual)",
        correct: true,
        explanation:
          "Only the second order was misclassified. Three correct predictions out of four give 75% accuracy on this small sample.",
      },
      {
        code: "correct / sum(actual)",
        explanation:
          "The sum of actual counts just the late orders. The denominator needs to include every order.",
      },
    ],
    preview: (choice, ui) => (
      <figure>
        <table className={styles.data}>
          <caption className="sr-only">{ui.results}</caption>
          <thead>
            <tr>
              <th>{ui.order}</th>
              <th>{ui.actual}</th>
              <th>{ui.predicted}</th>
            </tr>
          </thead>
          <tbody>
            {actual.map((value, i) => (
              <tr
                key={i}
                data-missed={choice !== null && predicted[i] !== value}
              >
                <th scope="row">{i + 1}</th>
                <td>{value}</td>
                <td>{predicted[i]}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <figcaption>
          {choice === null
            ? ui.onTime
            : ui.formula + " " + ["50%", "75%", "100%"][choice]}
        </figcaption>
      </figure>
    ),
  },
  alertLesson,
  rateLesson("precision"),
  rateLesson("recall"),
];

function Challenge({
  skill,
  lesson,
  onComplete,
  onPass,
  onMistake,
  exercise,
  lang,
}: Pick<Props, "skill" | "lesson" | "onComplete" | "onPass" | "onMistake"> & {
  exercise: Exercise;
  lang: Language;
}) {
  const group = useId();
  const { locale, t } = useLocale();
  const course = skillById(skill, locale)!;
  const title = course.lessons[lesson]?.[0] ?? t("Practice");
  const local = exerciseCopy(locale);
  const copy = local?.[skill][lesson];
  const first = useRef<HTMLInputElement>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const answer = selected === null ? null : exercise.choices[selected];
  const passed = checked && !!answer?.correct;
  const [before, after] = exercise.snippet.split("___");

  function submit() {
    if (passed) return onComplete();
    if (checked) {
      setSelected(null);
      setChecked(false);
      first.current?.focus();
    } else {
      setChecked(true);
      if (answer?.correct) onPass?.();
      else if (answer) onMistake?.();
    }
  }

  return (
    <section className={styles.lesson}>
      <LessonIntro skill={skill} topic={course.name} title={title} prompt={copy?.[1] ?? exercise.prompt} />
      <div className={styles.workspace}>
        <section className={styles.board}>
          <div className={styles.boardTitle}>
            <h2>{copy?.[0] ?? exercise.topic}</h2>
            <span>
              <CodeXml size={16} aria-hidden />
              {languageNames[lang]}
            </span>
          </div>
          <pre className={styles.preview}>
            <code>
              {before}
              <mark>{answer?.code ?? "___"}</mark>
              {after}
            </code>
          </pre>
          <div aria-live="polite">{exercise.preview(selected, previewLabels(locale))}</div>
        </section>
        <div className={styles.task}>
          <fieldset disabled={passed}>
            <legend>{local?.ui.blank ?? exercise.question}</legend>
            <div className={styles.stack}>
              {exercise.choices.map(({ code }, i) => (
                <label key={code} className={styles.option}>
                  <input
                    ref={i === 0 ? first : undefined}
                    type="radio"
                    name={group}
                    checked={selected === i}
                    onChange={() => {
                      setSelected(i);
                      setChecked(false);
                    }}
                  />
                  <code>{code}</code>
                </label>
              ))}
            </div>
          </fieldset>
          <div role="status" aria-atomic="true">
            {checked && answer && (
              <div className={styles.feedback} data-pass={passed}>
                <ResultCompanion passed={passed} />
                <div>
                  <strong>
                    {passed ? t("Challenge complete") : t("One thing to fix")}
                  </strong>
                  <p>{selected === null ? null : copy?.[2 + selected] ?? answer.explanation}</p>
                </div>
              </div>
            )}
          </div>
          <Button variant="filled" onClick={submit} disabled={!answer}>
            {passed ? (
              <>
                {t("Back to my path")} <ArrowRight size={18} aria-hidden />
              </>
            ) : checked ? (
              <>
                <RotateCcw size={17} aria-hidden />
                {t("Try again")}
              </>
            ) : (
              <>
                <Check size={17} aria-hidden />
                {t("Check answer")}
              </>
            )}
          </Button>
        </div>
      </div>
    </section>
  );
}

export function Technical({
  skill,
  language,
  lesson,
  onComplete,
  onPass,
  onMistake,
}: Props) {
  const lang =
    skill === "dsa" &&
    (language === "cpp" || language === "c" || language === "java")
      ? language
      : "python";
  const exercises = skill === "dsa" ? dsa(lang) : ml;
  return (
    <Challenge
      key={skill + lang + lesson}
      skill={skill}
      lang={lang}
      lesson={lesson}
      exercise={exercises[lesson] ?? exercises[0]}
      onComplete={onComplete}
      onPass={onPass}
      onMistake={onMistake}
    />
  );
}
