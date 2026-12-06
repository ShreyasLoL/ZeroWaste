# SKILLS-ROUTING.md

Which skill to use for what, so they don't conflict. Read this first.

Project: Food Surplus Redistribution platform. Real-time web app connecting donors (restaurants, hostels, events) with nearby NGOs. Includes pickup scheduling and food-safety checks.

## Quality bar

Two goals, in this order:

1. **Works and is trustworthy:** clear, fast, accessible on phones, safe for food-safety info.
2. **Looks premium:** a decent showpiece. Not "finest in the world," but clearly above generic hackathon UI. Someone should look at it and think "this was designed."

Premium here means: a distinct visual identity (not default Inter plus purple gradient), strong typographic hierarchy, a deliberate color palette, generous spacing, consistent components, and smooth, polished interactions. It does not mean heavy effects, 3D, or decoration that slows the app or hurts clarity.

---

## Priority order (when skills disagree)

1. **web-design-guidelines**: accessibility and correctness. Never overridden.
2. **impeccable**: visual design decisions (type, color, layout, spacing). Single source of truth for looks.
3. **emil-design-eng**: interaction feel and motion. Wins on animation, easing, timing, press and hover states.
4. **frontend-design**: baseline anti-generic guidance. Lowest priority; only fills gaps the others don't cover.

If two skills give conflicting advice on the same thing, the higher one wins. Do not blend them.

---

## Routing table

| Task | Use | Notes |
|---|---|---|
| Define the visual identity (palette, type pairing, tone) | `impeccable` | Do this once, up front. Record it in a DESIGN.md and reuse it everywhere. |
| Design a new screen or component | `impeccable`, then `frontend-design` | Impeccable decides the look. |
| Landing page / hero / first impression | `impeccable` (+ `hallmark` or `taste-skill` if installed) | This is the showpiece surface. Spend extra effort here. |
| Fix type, spacing, color, hierarchy | `impeccable` | Use its commands (`/typeset`, `/layout`, `/colorize`, etc.). |
| Critique or polish a finished screen | `impeccable` (`/critique`, `/polish`) | Run on every key screen before the demo. |
| Hover, press, transitions, easing, duration | `emil-design-eng` | |
| Pick a library (toasts, drag/drop, state, numbers, etc.) | `pick-ui-library` | Run it explicitly. Check `package.json` first. |
| Toast setup or bugs (e.g. "New donation nearby") | `ask-sonner` | |
| UI breaks with long names, empty lists, zero results | `break-ui` | Run before demo. |
| Layout jumps when live data updates | `fix-layout-shift` | Important for real-time lists. |
| Accessibility, UX, interface guideline review | `web-design-guidelines` | Run before shipping. |
| Docs for a library (maps, realtime, backend) | `context7` (optional) | |
| Study a reference design and borrow its structure | `hallmark` (optional) | Don't also run impeccable's redesign on the same screen. |

---

## Where to spend the polish (showpiece surfaces)

Put premium effort where people look first. Keep everything else clean and consistent, not elaborate.

**High polish:**
- Landing / hero section (strong headline, clear value, one memorable visual element)
- Donor "post surplus food" flow (fast, satisfying, clear confirmation)
- NGO live feed and map view (the core real-time experience)
- Pickup confirmation and status tracking
- Dashboard or impact summary (meals saved, donors, NGOs; good use of number display)

**Standard polish (clean, consistent, not fancy):**
- Settings, profile, auth forms, tables, admin screens

---

## Rules to avoid conflicts

- **One owner per concern.** Looks = impeccable. Feel = emil-design-eng. Don't ask two skills to restyle the same thing in one pass.
- **frontend-design is a fallback**, not a second opinion. Don't run it after impeccable on the same component.
- **One design system.** Define palette, type, spacing and radius once and reuse them. No per-screen improvisation.
- **Motion budget:** polished but restrained. Allowed: page and section entrances, toast entrance, button press feedback, list item enter for new donations, status changes, number count-ups on the impact stats, subtle hover states, small micro-interactions on key actions. Not allowed: decorative looping animation, heavy parallax, anything that blocks the user or delays a task. High-frequency actions get no animation. Respect `prefers-reduced-motion`.
- **Real-time updates:** new items must not shift existing layout (reserve space, animate in place). Check with `fix-layout-shift`.
- **Don't hand-roll** toasts, dropdowns, date pickers or maps. Ask `pick-ui-library` first.
- **Safety-critical UI** (food-safety checklist, expiry, allergens) must be high contrast and unambiguous. Clarity beats style; web-design-guidelines wins any argument.
- **Performance counts as design.** Premium look must not cost load time or smoothness on a mid-range phone.
- If a skill's advice contradicts an explicit project requirement, the requirement wins.

---

## Suggested workflow

**Once, up front:**
1. Define visual identity with `impeccable` (palette, type, tone, spacing, radius). Save it as DESIGN.md.
2. Pick libraries with `pick-ui-library`.

**Per screen:**
1. Design: `impeccable` (+ `frontend-design` for gaps)
2. Interaction and motion: `emil-design-eng`
3. Stress test: `break-ui`
4. Layout stability on live data: `fix-layout-shift`
5. Polish: `impeccable` `/critique`, then `/polish`

**Before the demo:**
1. `web-design-guidelines` full audit
2. Walk the showpiece surfaces end to end on a phone-sized viewport
3. Final `impeccable` `/polish` pass on the landing page and the live feed

---

## Not installed (don't use unless added)

`gsap-*`, `three-*` / `r3f-*`, `animate-expo`, `gestures`, `mobile-native`, `write-swift`: not needed for this web app. If you want one extra "wow" element on the landing page, add `gsap-core` and `gsap-scrolltrigger` and use them on that page only. If the project moves to mobile (Expo), add `animate-expo`, `gestures` and `mobile-native` and update this file.