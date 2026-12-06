---
name: Fast digit-mode switching
description: Responsive motion and scroll behavior when switching addition digit-length modes.
---

When switching between same-length and mixed-length addition modes, skip the animated height transition on narrow or touch screens, but preserve the switch's viewport position. Keep the smoother height transition on desktop.

**Why:** The user noticed the mode panels expanding with a slight lag on mobile and previously asked that switching not make the page jump.

**How to apply:** Preserve the mobile no-height-animation behavior and scroll anchoring when adjusting the digit-mode content or its transitions.
