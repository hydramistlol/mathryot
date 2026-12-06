---
name: Practice example previews
description: Product rule for examples shown in configuration and before a practice session.
---

Examples shown in configuration and before practice are deterministic samples for the selected settings; they do not consume or randomize the session generator. In the addition settings panel, keep the two previews independent: the first reflects only the number of addends, while the second lists only the selected digit lengths and representative numbers. Prompts during live practice remain randomized according to the active settings.

Custom addition tasks support two or three addends for both sums and missing-addend questions; four addends are not offered. Basic sums are configured through the existing custom mode by selecting “sum” and two addends; do not add a duplicate preset. Mixed mode keeps its existing two-addend behavior.

Keep arithmetic expressions on one line, including three-addend tasks on phones; reduce their displayed size to fit rather than wrapping.

**Why:** The user wants clear, stable examples, asked to keep two and three addends while removing four, including for missing-addend tasks, and clarified that basic sums already fit the existing custom mode. The user also asked to separate the addition previews because having digit-length settings alter the addend-count sample was confusing.

**How to apply:** Keep setup previews stable for the same configuration, update each preview only for its associated controls, and keep sample-generation logic separate from live exercise prompts. Preserve the two/three-addend choices in both custom addition task types without creating a duplicate basic-sum preset.
