---
name: Practice example previews
description: Product rule for examples shown in configuration and before a practice session.
---

Examples shown in configuration and before practice are deterministic samples for the selected settings; they do not consume or randomize the session generator. In the addition settings panel, the “different lengths” selector cards already show sample values and digit counts; do not repeat them in a separate read-only preview block. The first preview reflects range, addend count, carry, and task kind, and must stay identical when switching between equal and different digit-length modes; digit-length selections do not change it. Prompts during live practice remain randomized according to the active settings.

Custom addition tasks support two or three addends for both sums and missing-addend questions; four addends are not offered. Basic sums are configured through the existing custom mode by selecting “sum” and two addends; do not add a duplicate preset. Mixed mode keeps its existing two-addend behavior.

Keep arithmetic expressions on one line, including three-addend tasks on phones; reduce their displayed size to fit rather than wrapping.

When switching from custom to mixed addition settings, preserve the visible example card's screen position immediately and without a height or scroll animation. The setting panel's total scroll range can naturally shrink as custom controls disappear.

**Why:** The user wants clear, stable examples, asked to keep two and three addends while removing four, including for missing-addend tasks, and clarified that basic sums already fit the existing custom mode. The user also said the digit selector already shows the selected range clearly and asked to remove the duplicated read-only preview. For mode changes, they want the page to stay steady without added animation or processing load.

**How to apply:** Use fixed representative examples that change only when their relevant settings change. Keep the first sample stable across the equal/different mode toggle; let it follow the shared range, two/three addends, carry, and sum/missing choice. Keep digit-length sample values inside the selectable cards and do not add a duplicate read-only block. Keep preview logic separate from live prompts and preserve the two/three-addend choices without creating a duplicate basic-sum preset. When hiding custom settings, preserve the visible example card position with a synchronous layout correction, not an animation.
