import type { Question } from "@tintelix/schema";

export const bashScriptingQuestions: Question[] = [
  {
    id: "bs-make-script",
    lesson: "linux-bash-scripting",
    step: "run-it",
    level: 1,
    type: "order",
    prompt: "Put making and running a script on a server with no editor in order.",
    items: ["Start writing it with cat > ~/hello.sh <<'EOF'", "Type its lines, the first one #!/bin/bash", "End with a line that's just EOF", "chmod +x ~/hello.sh, then run ~/hello.sh"],
    why: "The heredoc writes every line until EOF; the x permission then lets the script run by its path, with the #! line naming bash.",
  },
  {
    id: "bs-no-spaces",
    lesson: "linux-bash-scripting",
    step: "no-spaces",
    level: 1,
    type: "choice",
    prompt: "A script has the line name = Ada. What happens when it runs?",
    options: ["bash looks for a command called name", "name is set to Ada, spaces trimmed", "The script stops with a syntax error"],
    answer: 0,
    why: "With spaces, bash reads a command, name, with two arguments, = and Ada. There's no such command, and the next lines still run, with $name empty.",
  },
  {
    id: "bs-quote-f",
    lesson: "linux-bash-scripting",
    step: "for",
    level: 2,
    type: "tradeoff",
    prompt: "A for loop goes over ~/shop/data/*.csv, and one file is called march export.csv. How should the loop's body use $f?",
    options: [
      { text: 'Quoted, as "$f"', why: "The name stays one word, space and all, so commands get the real file." },
      { text: "Unquoted, as $f", why: "bash splits it at the space into two words, .../march and export.csv, and neither is the file." },
      { text: "As ${f}", why: "Braces mark where the name ends, but they don't stop the split at the space." },
    ],
    answer: 0,
  },
];
