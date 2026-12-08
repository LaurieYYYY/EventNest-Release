# EventNest — UI Design System & Visual Style Guide

> - **Project:** EventNest: A Campus Event Finder
> - **Style direction:** PolyU Red Brick × Warm Minimalism

---

## 1. Design vision

EventNest helps university students discover and manage campus events. The **brick red, warm beige and deep warm gray** palette draws on PolyU's red-brick architecture. The overall style is **warm, calm, minimal, approachable and modern**.

### Design principles

1. **Restrained color** — Use muted brick red as the brand accent and reserve vivid red for small areas.
2. **Content first** — Give the event title, time, location and participation details priority over decoration. Event covers can bring more color to a page.
3. **Consistency and reuse** — Use shared tokens and components across Explore, Event Details, My Bookmarks, My Events, Event Form, authentication and Profile.
4. **Clear interaction** — Use sufficient contrast to make actions, event statuses and form errors easy to distinguish.
5. **Responsive and accessible** — Keep navigation, content hierarchy and controls usable from a 360 px phone viewport through desktop widths.

As a visual guideline, use warm white or light beige for about **70–80%** of the composition and brick-red accents for about **10–15%**. Deep warm gray, sage and event imagery can fill the remaining space.

---

## 2. Color palette

| Role | Token | Hex | Usage |
|---|---|---|---|
| Primary Brick Red | `--color-primary` | **`#A65B52`** | Brand logo accents, primary CTAs, selected filters, active navigation, bookmark highlight |
| Primary Hover | `--color-primary-hover` | `#8F4941` | Hover / active primary buttons |
| Primary Light | `--color-primary-light` | `#F5EAE6` | Soft brick tint, selected card/notice backgrounds |
| Page Background | `--color-background` | **`#FAF8F5`** | Main page backdrop |
| Surface | `--color-surface` | `#FFFFFF` | Event cards, input fields, modal/card surfaces |
| Muted Surface | `--color-surface-muted` | `#F3ECE5` | Alternate sections, placeholder image areas |
| Main Text | `--color-text` | **`#34302E`** | Headings, card titles, body text |
| Secondary Text | `--color-text-secondary` | `#766E68` | Metadata, helper text, timestamps |
| Border | `--color-border` | `#E7DFD8` | Input/card boundaries, separators |
| Sage Green | `--color-accent` | **`#4E6255`** | Supporting status/accent text |
| Sage Light | `--color-accent-light` | `#EDF1EC` | Status pill background |

### Color usage rules

- Primary buttons: **brick red background + white text**; hover uses deeper brick red.
- Secondary buttons: **white or warm ivory + brick red text/border**.
- Headings and main paragraphs: **warm charcoal**, **not** brick red; reserve brick red for deliberate emphasis.
- Cards: **white surface + subtle warm-gray border + very light shadow**, not colorful backgrounds.
- Inputs: white background, warm gray border; focus ring uses primary brick red.
- Avoid large red gradients, repeated red headings, and high-saturation decorative blocks.
- **Never use color alone to communicate meaning.** Always include status text/icon or accessible label.

### Contrast guardrails

For the planned color pairings, approximate WCAG contrast ratios are:

| Foreground / background | Contrast | Guidance |
|---|---:|---|
| `#FFFFFF` / `#A65B52` | ~4.95:1 | Suitable for ordinary button text (WCAG AA 4.5:1) |
| `#FFFFFF` / `#8F4941` | ~6.57:1 | Stronger hover contrast |
| `#34302E` / `#FAF8F5` | ~12.32:1 | Good for primary body/headings |
| `#766E68` / `#FAF8F5` | ~4.72:1 | Acceptable regular-size metadata text |
| `#4E6255` / `#FFFFFF` | ~6.56:1 | Suitable for dark sage text |

These are calculated from the proposed hex values; verify final states on actual screens. Do **not** use primary brick red for small text on `#F5EAE6` without rechecking contrast. Border-only distinctions may require additional focus/outline indicators.

---

## 3. Typography

- **Font family:** `Inter`, fallback to `system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`.
- **Voice:** friendly, direct, uncluttered; keep button labels action-oriented (`Create Event`, `Save Note`, `Edit Profile`).
- **Hierarchy** (recommended starting sizes, adapt responsively):

| Element | Desktop | Mobile | Weight |
|---|---|---|---|
| Page heading / hero | 32–40 px | 26–30 px | 700 |
| Section heading | 22–26 px | 20–22 px | 600–700 |
| Card title | 17–20 px | 16–18 px | 600 |
| Body | 15–16 px | 15–16 px | 400 |
| Metadata / helper | 13–14 px | 13–14 px | 400–500 |
| Button / navigation | 14–16 px | 14–16 px | 500–600 |

- Line height: `1.5–1.65` for body content; slightly tighter for headings.
- Avoid using extra-small text for essential event time, location, or participation instructions.
- Keep decorative uppercase labels limited to small category/date markers.

---

## 4. Layout, spacing and shape

| Property | Recommended rule |
|---|---|
| Spacing scale | 4 / 8 / 12 / 16 / 24 / 32 / 48 / 64 px |
| Content max width | `1120–1200px` |
| Main page gutters | 24–32 px desktop, 16 px mobile |
| Card radius | **12 px** |
| Button / input radius | **8 px** |
| Status / category pill | **999 px** (fully rounded) |
| Card border | 1 px `--color-border` |
| Card shadow | `0 3px 14px rgba(52, 48, 46, 0.05)` |
| Transitions | 150–200 ms, subtle color/transform changes only |

Explore uses **3 columns** above 900 px, **2 columns** from 561 to 900 px and **1 column** at 560 px and below. Let critical content grow to fit longer descriptions. Maintain comfortable interactive target sizes of about 44 px where practical.

---

## 5. Core UI components

### 5.1 Global navigation

- Logo: **EventNest** wordmark + simple calendar/event icon in brick red; no need to reproduce official PolyU crest.
- Shared navigation shows Explore. Signed-in users also see My Bookmarks, My Events, Profile and Sign out. Guests see Sign in and Register.
- The same links wrap on narrow screens. My Events contains the primary `Create Event` action.
- Surface: white/warm ivory with a discreet bottom border; avoid a fully red navbar.

### 5.2 Explore page

- Hero title: **“Discover what's happening.”**
- Subtitle: **“Find your next experience on campus.”**
- Wide search input with search icon and meaningful placeholder.
- Categories as pills/chips: selected = brick red fill + white text; unselected = light surface + border + dark text.
- Event grid with consistent card height where feasible; title, category, event time/date, location, status, bookmark count and bookmark action.
- Display empty-result and loading states with calm typography and short guidance.

### 5.3 Event card

- White body, 12 px radius, subtle border and very light shadow.
- Image area: real activity photo when valid; otherwise soft cream placeholder with small icon or subtle abstract illustration.
- Text emphasis order: **title → time/date → location → status / bookmark info**.
- Category label may use brick red for restrained emphasis.
- Bookmark icon: outline when unsaved, filled/highlighted when saved; provide an accessible label.
- Card click opens Event Details; separate bookmark button must not accidentally trigger navigation.

### 5.4 Event Details

- Page title and key metadata remain highly readable.
- Clear CTA showing actual participation method (`Registration Link`, `Email Organizer`, `Walk-in`, etc.); never imply the app performs internal registration.
- Event status and bookmark count in a predictable position.
- Announcements/Event Updates visually separated from original event details using section heading, separators or a light tinted surface.
- For the creator, Edit/Delete/Manage Updates controls appear clearly, but backend ownership checks remain mandatory.

### 5.5 Forms and authentication

- Unified form patterns for Register, Login, Create/Edit Event, Profile Edit, Bookmark Notes, Update Editor.
- Labels visible above inputs; show example formats for date/time or URLs where useful.
- Input borders neutral by default; brick-red focus ring; validation error uses an **explicit error label** and a distinct error color rather than the brand primary.
- Primary action anchored at the end of the form; secondary Cancel is clearly distinct.
- Save/loading/success/error feedback must be visible; disabling duplicate submits is recommended.
- Confirmation modal before deleting an event/account; especially emphasize account-deletion consequences.

### 5.6 Bookmarks and personal notes

- Reuse the same event card visual language as Explore.
- The **private note** is a small dedicated area beneath event metadata; use muted surface or border, not a prominent colored block.
- `Edit Note` opens an inline editor with `Save Note` as the primary action and `Cancel` as secondary.
- Make it clear that a note is **private to the bookmarking user**.

### 5.7 Status and semantic colors

| State | Appearance | Semantic rationale |
|---|---|---|
| **Upcoming** | light sage background + dark sage text (`#EDF1EC`, `#4E6255`) | Calm, forward-looking |
| **Ongoing** | pale warm brick background + dark brick text (`#F5EAE6`, `#8F4941`) | Current/active without bright red |
| **Ended** | light neutral gray + warm charcoal/gray text | Secondary/inactive |
| **Error / destructive** | separate accessible warning red, with warning icon/text | Should not be confused with brand brick red |
| **Success** | sage/green with explicit success copy | Clear confirmation |

Do **not** use the same brand brick red for ordinary primary actions and destructive confirmations without additional differentiation.

---

## 6. Page-by-page visual consistency

| Page / view | Main visual focus | Avoid |
|---|---|---|
| Explore | Search/filter + welcoming event grid | Dense banners and oversized decoration |
| Event Details | Event title, key info, actions, announcements | Buried participation details |
| Login / Register | Compact centered form, calm whitespace | Full-screen saturated-red background |
| My Bookmarks | Saved cards + readable personal notes | Bright note panels on every card |
| My Events | Owned-event list + Create Event action | Unclear owner controls |
| Create/Edit Event | Well-grouped form sections, readable labels | Long unstructured single-column form without spacing |
| Profile | Simple user info + edit action; separated delete zone | Destructive button looking like a primary CTA |

---

## 7. CSS design tokens — implementation baseline

Put shared tokens in **`client/css/tokens.css`** or near the top of the global stylesheet. Components should reference tokens rather than scattering hex values throughout the codebase.

```css
:root {
  /* Brand */
  --color-primary: #A65B52;
  --color-primary-hover: #8F4941;
  --color-primary-light: #F5EAE6;

  /* Backgrounds */
  --color-background: #FAF8F5;
  --color-surface: #FFFFFF;
  --color-surface-muted: #F3ECE5;

  /* Text */
  --color-text: #34302E;
  --color-text-secondary: #766E68;

  /* Dividers & accents */
  --color-border: #E7DFD8;
  --color-accent: #4E6255;
  --color-accent-light: #EDF1EC;

  /* Shape / elevation */
  --radius-card: 12px;
  --radius-button: 8px;
  --radius-pill: 999px;
  --shadow-card: 0 3px 14px rgba(52, 48, 46, 0.05);

  /* Typography */
  --font-sans: "Inter", system-ui, -apple-system, BlinkMacSystemFont,
               "Segoe UI", sans-serif;

  /* Layout */
  --content-max-width: 1160px;
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-6: 24px;
  --space-8: 32px;
  --space-12: 48px;
}

body {
  margin: 0;
  font-family: var(--font-sans);
  color: var(--color-text);
  background: var(--color-background);
  line-height: 1.55;
}

.button-primary {
  background: var(--color-primary);
  color: #fff;
  border: 1px solid var(--color-primary);
  border-radius: var(--radius-button);
}
.button-primary:hover {
  background: var(--color-primary-hover);
  border-color: var(--color-primary-hover);
}

.card {
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-card);
  box-shadow: var(--shadow-card);
}

:focus-visible {
  outline: 2px solid var(--color-primary-hover);
  outline-offset: 3px;
}
```

**Implementation note:** these are baseline values, not a full component library. Build reusable classes (`.button-secondary`, `.event-card`, `.status-pill`, `.form-field`, `.empty-state`, etc.) that consume the same tokens. Add explicit hover, focus, disabled, invalid and loading states.

---

## 8. Asset and imagery guidelines

- Prefer authentic campus/event imagery, licensed and appropriately attributed; do not imply affiliation with PolyU by using its official crest without permission.
- Avoid overly glossy AI-generated illustrations or excessive ornamental icons.
- Consistent image ratio across card grid, e.g. **16:9**.
- Use a gentle cream placeholder when no cover is provided; **not** a broken image.
- Compress and resize images for fast mobile loading and low hosting cost.
- Icons should have consistent line weight and size; use a restrained set (calendar, location, bookmark, search, user, edit, trash).

---

## 9. Accessibility

- Meet WCAG AA contrast targets of at least 4.5:1 for normal text and 3:1 for large text.
- Use persistent form labels and field errors that explain how to correct the input.
- Support keyboard access to navigation, filters, bookmark controls, dialogs and forms. Give focused controls a visible outline.
- Distinguish primary, secondary and destructive actions. Pair status colors with text labels.
- Keep text and controls usable at widths down to **360 px**.
- Use consistent feedback for loading, empty, success and error states.
- Render user-supplied descriptions, announcements and notes as text.

[Browser test cases](test-results.md#core-application)
