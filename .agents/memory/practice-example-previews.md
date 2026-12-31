---
name: Practice example previews
description: Product rule for examples shown in configuration and before a practice session.
---

Examples shown in configuration and before practice are deterministic samples for the selected settings; they do not consume or randomize the session generator. In the addition settings panel, the “different lengths” selector cards already show sample values and digit counts; do not repeat them in a separate read-only preview block. The preview reflects range, addend count, carry, task kind, and selected digit lengths. Switching between equal and different digit-length modes intentionally changes the example. Prompts during live practice remain randomized according to the active settings.

For addition-settings visual design, keep headings and descriptions within two lines on mobile, with consistent typography, parent-aligned headings and clear separation between groups. Keep copy concise and contextual rather than adding decorative explanation.

**Why:** The user explicitly required short mobile text, a unified grid and typography, and less visual noise in the addition-settings redesign.

**How to apply:** Check both 360px and 390px layouts, including conditional carry and digit-length explanations; shorten copy without concealing essential settings.

Live generation rules now apply to all four operations and all ranges, not only 10–99. See [Arithmetic exercise quality](arithmetic-exercise-quality.md). Keep deterministic preview logic separate from live-generation quality filters.

Custom addition tasks support two or three addends for both sums and missing-addend questions; four addends are not offered. Basic sums are configured through the existing custom mode by selecting “sum” and two addends; do not add a duplicate preset. Mixed mode keeps its existing two-addend behavior.

Keep arithmetic expressions on one line, including three-addend tasks on phones; reduce their displayed size to fit rather than wrapping.

In live practice addition equations, align every plus sign on the same vertical center regardless of which addend is missing or which screen width is active.

When switching from custom to mixed addition settings at the bottom of the page, smooth the desktop scroll to the new bottom using native browser scrolling, without leaving a persistent blank gap. Keep mobile behavior unchanged and respect reduced-motion preferences. When the visible example card is not at the bottom, preserve its screen position immediately without a height animation.

Do not show the selected addend count in the first sample card heading; the selected control and equation already show it. When the addition range is “all digit lengths,” use the short “Все разрядности” badge instead. Keep the equation a fixed representative sample, not a random preview.

**Why:** The user wants clear, stable examples, asked to keep two and three addends while removing four, including for missing-addend tasks, and clarified that basic sums already fit the existing custom mode. They want broad range coverage without repeated answers or short ascending/descending sequences; near-consecutive examples such as 40, 41, 44 and 9, 8, 7 are specifically unacceptable. They rejected the farthest-value strategy for 10–99 after it produced endpoint alternation like 20, 99, 21, 98, and approved randomized answer bands, fewer repeated addends, and better tens/unit digit balance for that range before changing other ranges. They reported that plus signs still looked misaligned when the first addend was missing, so their vertical alignment must not depend on the blank's position. The user also said the digit selector already shows the selected range clearly and asked to remove the duplicated read-only preview. For mode changes, they want desktop scrolling to feel smooth without a persistent blank gap or heavy animation, and mobile behavior unchanged. They prefer the preview heading to identify “Все разрядности” rather than repeat the addend count.

**How to apply:** Use fixed, deterministic representative examples that change only when their relevant settings change. Let the addition preview follow range, selected digit lengths, two/three addends, carry, and sum/missing choice. Keep digit-length sample values inside the selectable cards and do not add a duplicate read-only block. Keep preview logic separate from live prompts and preserve the two-/three-addend choices without creating a duplicate basic-sum preset. In the first sample heading, omit the addend-count badge and show “Все разрядности” only for the all-ranges choice. Apply the shared live-generation quality rules to every operation and range. Align all plus signs to the same vertical center for any missing-addend position and viewport width. When hiding custom settings at the desktop page bottom, use short native smooth scrolling with temporary offscreen height compensation; never leave a lasting gap, and keep mobile behavior unchanged.
