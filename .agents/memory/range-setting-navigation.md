---
name: Range setting navigation
description: Interaction behavior for jumping from multiplication options to the number-range control.
---

When a user follows the multiplication settings link to the number-range section, complete smooth scrolling before focusing and highlighting the destination. Detect `scrollend` where supported and use a brief scroll-idle fallback elsewhere; do not rely on one fixed delay because scroll duration varies on mobile. Respect reduced-motion preferences with immediate scrolling.

**Why:** The user noticed the highlight appearing while the page was still scrolling and asked for it to start only after scrolling stops.

**How to apply:** Preserve this order and fallback behavior when changing the number-range shortcut or its highlight animation.
