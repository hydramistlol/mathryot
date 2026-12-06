---
name: Practice example previews
description: Product rule for examples shown in configuration and before a practice session.
---

Examples shown in configuration and before practice are deterministic samples for the selected settings; they do not consume or randomize the session generator. In the addition settings panel, the “different lengths” selector cards already show sample values and digit counts; do not repeat them in a separate read-only preview block. The first preview reflects range, addend count, carry, and task kind, and must stay identical when switching between equal and different digit-length modes; digit-length selections do not change it. Prompts during live practice remain randomized according to the active settings.

Custom addition tasks support two or three addends for both sums and missing-addend questions; four addends are not offered. Basic sums are configured through the existing custom mode by selecting “sum” and two addends; do not add a duplicate preset. Mixed mode keeps its existing two-addend behavior.

Keep arithmetic expressions on one line, including three-addend tasks on phones; reduce their displayed size to fit rather than wrapping.

When switching from custom to mixed addition settings at the bottom of the page, smooth the desktop scroll to the new bottom using native browser scrolling, without leaving a persistent blank gap. Keep mobile behavior unchanged and respect reduced-motion preferences. When the visible example card is not at the bottom, preserve its screen position immediately without a height animation.

Do not show the selected addend count in the first sample card heading; the selected control and equation already show it. When the addition range is “all digit lengths,” use the short “Все разрядности” badge instead. Keep the equation a fixed representative sample, not a random preview.

**Why:** The user wants clear, stable examples, asked to keep two and three addends while removing four, including for missing-addend tasks, and clarified that basic sums already fit the existing custom mode. The user also said the digit selector already shows the selected range clearly and asked to remove the duplicated read-only preview. For mode changes, they want desktop scrolling to feel smooth without a persistent blank gap or heavy animation, and mobile behavior unchanged. They prefer the preview heading to identify “Все разрядности” rather than repeat the addend count.

**How to apply:** Use fixed representative examples that change only when their relevant settings change. Keep the first sample stable across the equal/different mode toggle; let it follow the shared range, two/three addends, carry, and sum/missing choice. Keep digit-length sample values inside the selectable cards and do not add a duplicate read-only block. Keep preview logic separate from live prompts and preserve the two/three-addend choices without creating a duplicate basic-sum preset. In the first sample heading, omit the addend-count badge and show “Все разрядности” only for the all-ranges choice. When hiding custom settings at the desktop page bottom, use short native smooth scrolling with temporary offscreen height compensation; never leave a lasting gap, and keep mobile behavior unchanged.
