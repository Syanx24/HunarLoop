import { useId, useRef, useState, type ReactNode } from "react";
import {
  ArrowRight,
  Check,
  CircleCheck,
  CodeXml,
  Lightbulb,
  RotateCcw,
} from "lucide-react";
import { Button } from "./ui/button";
import { LessonIntro } from "./lesson-intro";
import { languageNames, skillById } from "./skills";
import styles from "./technical.module.css";

type Props = {
  skill: "dsa" | "aiml";
  language: string;
  lesson: number;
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
  preview: (choice: number | null) => ReactNode;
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
  return (
    <figure>
      <ol className={styles.cells} aria-label="Stock by shelf index">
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

function arrayCode(lang: Language, numbers: number[]) {
  const values = numbers.join(", ");
  return {
    c: "int stock[] = {" + values + "};",
    cpp: "std::array<int, 5> stock =\n    {" + values + "};",
    java: "int[] stock = {" + values + "};",
    python: "stock = [" + values + "]",
  }[lang];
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
      preview: (choice) => {
        const index = choice === null ? null : [3, 2, 1][choice];
        return (
          <Shelf
            values={stock}
            active={index === null ? [] : [index]}
            caption={
              index === null
                ? "The numbers in brackets are indices."
                : "Printed value · " + stock[index]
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
      preview: (choice) => {
        const index = choice === null ? null : [4, 0, 1][choice];
        return (
          <Shelf
            values={stock}
            active={index === null ? [] : [index]}
            caption={
              index === null
                ? "The loop stops at the first true condition."
                : "Stopped at index " + index + " · " + stock[index] + " items"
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
      preview: (choice) => (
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
              ? "Middle · index 2 holds 8"
              : "Remaining range · " + ["3 to 4", "0 to 1", "2 to 4"][choice]
          }
        />
      ),
    },
  ];
}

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
    preview: (choice) => {
      const column = choice === null ? -1 : [1, 0, 2][choice];
      return (
        <figure>
          <table className={styles.data}>
            <caption className="sr-only">Past orders</caption>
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
          <figcaption>0 means on time. 1 means late.</figcaption>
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
    preview: (choice) => {
      const test = choice === null ? null : [20, 80, 2][choice];
      return (
        <figure>
          <div className={styles.split} aria-hidden>
            {test !== null && <span style={{ width: test + "%" }} />}
          </div>
          <figcaption>
            {test === null
              ? "100 orders · Choose a test share"
              : 100 - test + " training orders · " + test + " test orders"}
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
    preview: (choice) => (
      <figure>
        <table className={styles.data}>
          <caption className="sr-only">Test results</caption>
          <thead>
            <tr>
              <th>Order</th>
              <th>Actual</th>
              <th>Predicted</th>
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
            ? "0 means on time. 1 means late."
            : "Your formula gives " + ["50%", "75%", "100%"][choice]}
        </figcaption>
      </figure>
    ),
  },
];

function Challenge({
  skill,
  lesson,
  onComplete,
  exercise,
  lang,
}: Pick<Props, "skill" | "lesson" | "onComplete"> & {
  exercise: Exercise;
  lang: Language;
}) {
  const group = useId();
  const title = skillById(skill)?.lessons[lesson]?.[0] ?? "Practice";
  const first = useRef<HTMLInputElement>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const answer = selected === null ? null : exercise.choices[selected];
  const passed = checked && !!answer?.correct;
  const Icon = passed ? CircleCheck : Lightbulb;
  const [before, after] = exercise.snippet.split("___");

  function submit() {
    if (passed) return onComplete();
    if (checked) {
      setSelected(null);
      setChecked(false);
      first.current?.focus();
    } else {
      setChecked(true);
    }
  }

  return (
    <section className={styles.lesson}>
      <LessonIntro skill={skill} title={title} prompt={exercise.prompt} />
      <div className={styles.workspace}>
        <section className={styles.board}>
          <div className={styles.boardTitle}>
            <h2>{exercise.topic}</h2>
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
          <div aria-live="polite">{exercise.preview(selected)}</div>
        </section>
        <div className={styles.task}>
          <fieldset disabled={passed}>
            <legend>{exercise.question}</legend>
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
                <Icon size={21} aria-hidden />
                <div>
                  <strong>
                    {passed ? "Challenge complete" : "One thing to fix"}
                  </strong>
                  <p>{answer.explanation}</p>
                </div>
              </div>
            )}
          </div>
          <Button variant="filled" onClick={submit} disabled={!answer}>
            {passed ? (
              <>
                Back to my path <ArrowRight size={18} aria-hidden />
              </>
            ) : checked ? (
              <>
                <RotateCcw size={17} aria-hidden />
                Try again
              </>
            ) : (
              <>
                <Check size={17} aria-hidden />
                Check answer
              </>
            )}
          </Button>
        </div>
      </div>
    </section>
  );
}

export function Technical({ skill, language, lesson, onComplete }: Props) {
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
    />
  );
}
