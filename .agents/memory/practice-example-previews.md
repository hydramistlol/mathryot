---
name: Practice example previews
description: Product rule for examples shown in configuration and before a practice session.
---

Examples shown in configuration and before practice are deterministic samples for the selected settings; they do not consume or randomize the session generator. Prompts during live practice remain randomized according to the active settings.

For custom addition practice, both sum and missing-addend tasks support two or three addends; four addends are not offered. Mixed mode keeps its existing two-addend behavior.

Keep arithmetic expressions on one line, including three-addend tasks on phones; reduce their displayed size to fit rather than wrapping.

**Why:** The user finds multi-line expressions unattractive and asked for long examples to fit the screen.

**Why:** The user wants clear, stable examples and explicitly asked to keep two and three addends while removing four, including for missing-addend tasks.

**How to apply:** Keep setup previews stable for the same configuration, update them only to reflect selected options, and keep their sample-generation logic separate from live exercise prompts. Preserve the two/three-addend choices in both custom addition task types.
