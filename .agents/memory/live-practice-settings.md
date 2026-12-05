---
name: Live practice settings
description: Product behavior for editing operations and problem variants during an active practice session.
---

When settings open during active practice, pause the session and answer countdown. On close, resume only if the session was running before settings opened. There is no separate Mix tab: a single session draws from every enabled operation, using that operation's own range and multiplication options. Disabled operations never generate prompts. When multiple operations are enabled, schedule them in shuffled cycles with each enabled operation appearing once per cycle and no operation repeated immediately; with only one enabled operation, it necessarily repeats. If practice settings change during a session, apply the new set immediately with a fresh prompt; timer-only edits should preserve the current prompt.

Answer timers are configured per operation. A prompt uses the timer setting for its own operation; when that timer is disabled, hide its countdown and do not advance the prompt on timeout, while the overall session clock continues. Moving to another operation switches to that operation's timer setting. Editing the timer for the current prompt while settings are open preserves the prompt and applies the new countdown when settings close; editing a different operation's timer does not reset the current countdown. Replacing a prompt does not change the score.

**Why:** The user wants enabled operations to be fairly mixed, with separate answer times per operation, without a separate Mix feature.

**How to apply:** Preserve these rules when changing the settings panel, operation availability, problem generation, timers, or session start. Do not add or rely on a separate Mix mode.
