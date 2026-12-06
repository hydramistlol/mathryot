---
name: Arithmetic exercise quality
description: User expectations and tradeoffs for live exercise quality across all arithmetic operations.
---

The user wants varied, nontrivial exercises for addition, subtraction, multiplication and division, respecting every existing setting. Quality of the operands comes before balancing the result distribution. Do not return a simple exercise merely to obtain an unused answer.

**Why:** The user repeatedly rejected answer-only balancing: it produced ascending/descending walks, low/high endpoint alternation, and three-addend exercises dominated by numbers like 1000, 2001 and repeated addends. They explicitly expanded the request to all operations and ranges and asked for substantial automated checks, not a few sample sequences.

For missing-addend tasks, diversity must cover both the hidden number and the visible total after `=`. Changing the operands while repeatedly showing similar totals does not meet the user's requirement. This applies to equal and mixed digit lengths, two and three addends, and every carry option.

**Why:** The user explicitly reported that missing numbers changed while the visible totals did not follow the improved generation rules. Checking only the unknown answer misses the part of the exercise the learner actually sees.

**How to apply:** Treat reordered commutative operands as the same exercise; moving a missing-addend blank is not a new number combination. Avoid repeated digits within freely chosen multi-digit operands and identical three-addend column digits. Preserve necessary template exceptions such as fixed ×11/×99, ending-in-1 techniques, and table square facts. Do not claim every digit can be globally distinct in three four-digit operands, or that a finite domain can avoid repeats forever. Keep range/carry constraints and exact integer division valid. A small no-carry three-addend domain mathematically cannot distribute high digits like an unrestricted domain; do not introduce carry to fake variety. Check constraints, variety, finite-domain exhaustion, commutative repeats, reload history and generation cost with reproducible tests. Preview samples must remain deterministic and independent of this live generator.
