# Mobile UX audit

Status: observations only, nothing implemented (2026-12-20)

Friction points for mobile use of the app. They come from reading the code (commit `93ca072`), not from a test session on a device: check them on a real phone before acting. File references point to that commit.

## High priority: felt on every use

### 1. Navigation is not in the URL

Switching between the list and the trip detail only depends on the `selectedTrip` state (`app/components/trips/TripsApp.tsx:15`). Consequences:

- The Android back button or the iOS back swipe leaves the app or goes to the previous page instead of returning to the list.
- Reloading loses the open trip.
- The `?trip=` link of reminder notifications is a workaround for this same gap.

Suggestion: a `/trips/[id]` route fixes all three.

### 2. One-tap deletion, with no confirmation or undo

- The ✕ on a trip card deletes the trip and all its items (`app/components/trips/TripCard.tsx:45`).
- The ✕ on an item is 32px wide and sits right next to the `+` quantity button (`app/components/trips/ItemRow.tsx:68`), so a thumb easily hits the wrong one.

Suggestion: an "Undo" toast rather than a confirmation dialog, and trip deletion moved into a menu on the detail screen.

### 3. Adding several items in a row is slow

In `app/components/trips/AddItemForm.tsx`:

- Tapping the `+` button takes focus away from the input, so the keyboard closes after every item.
- The category resets after each item: adding 6 toiletries means picking "Toiletries" 6 times.
- The form takes two lines (name and quantity, then category and button), which eats height while the keyboard is open.

Suggestions: keep the focus after submit, keep the last category, set `enterKeyHint`, suggest names from items already entered, and show a single line by default.

Done (2026-12-20): focus kept after submit, last category kept, `enterKeyHint` set, single-line form (name, category, button). Quantity left the form and is adjusted on the item row. Not done: name suggestions.

### 4. Items cannot be edited

The item `PATCH` endpoint only accepts the quantity (`app/api/trips/[tripId]/items/[itemId]/route.ts:15`). A typo or a wrong category means deleting the item and creating it again.

Done (2026-12-20): the `PATCH` endpoint accepts `name`, `categoryId` and `quantity`, each optional. A pencil on the item row, next to the ✕, opens a dialog that only edits the name and category.

### 5. Screens open on forms instead of content

- Home: the trip creation form (name, destination, template grid, two dates, button) is always shown above the list (`app/components/trips/TripSidebar.tsx:64`). With a few templates it takes half the screen.
- Detail: the header stacks title, two date pickers, tabs and the progress gauge, with the add form below the list. Little room is left for the list itself, which is the point of the screen.

Suggestion: a "New trip" button opening a bottom sheet where only the name is required, and dates shown as a subtitle that opens an editor on tap.

Done (2026-12-20): the home screen opens on the list, with a "New trip" button at the bottom that opens the creation form in a bottom sheet (shared `BottomSheet` component, centered dialog from md up). In the detail, the two date pickers became a subtitle line ("12 mars 2027 → 18 mars 2027", or "Ajouter des dates") that opens them in a bottom sheet. The creation form inputs moved to 16px on the way, since the sheet would otherwise trigger the iOS zoom. Not done: the add form stays below the list, where the thumb reaches it.

### 6. iOS zooms in on input focus

Safari iOS zooms on any input under 16px, including in the installed app. These inputs use `text-sm` (14px):

- trip creation (`app/components/trips/CreateTripForm.tsx:48`);
- login and signup (`app/components/auth/AuthForm.tsx:10`);
- account (`app/components/auth/AccountView.tsx:11`);
- template editor (`app/components/templates/TemplateEditor.tsx:14`).

This is the cheapest fix of the list.

Done (2026-12-20): every native input and `select` is now at least 16px (`text-base`). Trip creation was already fixed with point 5; login, signup, account and the template editor (including its category `select`) followed. The add-item and edit-item inputs were already at 16px, and the shadcn `Select` and date picker triggers are buttons, which do not trigger the zoom.

## Medium priority

### 7. Touch targets are too small

The quantity `−`/`+` buttons are 28px and almost touching (`app/components/trips/ItemRow.tsx:52`); Apple recommends at least 44px. Option: a clean row (checkbox, name, "×2") with the quantity set in a sheet opened by a long press or a tap on the name.

### 8. No loading or error feedback

- While trips load, the list shows "No trips yet", because `trips` defaults to `[]` (`app/components/trips/TripSidebar.tsx:72`).
- When an optimistic update fails, it is rolled back without any message: an item disappears or unchecks itself.

Done (2026-12-20): while the first load runs, the list shows three placeholder cards; if it fails, a message with a "Réessayer" button replaces it (a failed background refetch keeps the cached list). A failed write shows a red toast at the top of the screen, through a global `MutationCache.onError` that reads the message from each mutation's `meta`; the deferred deletion shows it too. On the way, adding an item and checking an item now fail on a non-2xx answer (they used to take an error body for a success): every trip and template write goes through a shared `sendJson` in `lib/fetch-json.ts`.

### 9. The app does not work offline

The service worker only caches `offline.html` (`public/sw.js`). In a hotel with a weak network, the Return tab becomes unusable. Persisting the React Query cache between launches would at least allow reading the list and checking items.

### 10. Hard to see what is left to pack

A checked item stays in place, struck through. On a 40-item list you have to scan everything. Options: move packed items to the bottom of each category, or add a "left to pack" filter.

### 11. Picking dates takes too many steps

- Two separate pickers, each in a popover that is not suited to mobile.
- The second date has a different label: "Arrivée" at creation, "Retour" in the detail.
- The "Sélectionner" placeholder is hardcoded (`app/components/trips/CreateTripForm.tsx:72`).

Suggestion: a single range picker in a bottom sheet.

## Low priority: polish

### 12. The tab is never preselected

It always opens on Packing. For an ongoing or finished trip, Return is probably the expected tab.

### 13. Secondary pages are awkward on mobile

- Templates and Account are only reachable through two small text links at the top right.
- In the template editor, the Save button sits at the bottom of a long form and does not stay visible.
- Cancel drops changes without warning.
- In the template grid of the creation form, nothing hints that a second tap deselects a template.

Suggestion: a bottom tab bar (Trips, Templates, Account) for a more native feel.

Done (2026-12-20): below md, a bottom tab bar (`AppTabBar`: Voyages, Modèles, Compte) replaces the header links and the "Retour" links on the three top-level screens; the open trip and the template editor leave it out, as screens that are a task. From md up nothing changes. In the template editor, Save sits in a bar stuck to the bottom of the screen, with the save error above it, and Delete stays in the form. Cancel asks for confirmation when the draft differs from what was loaded. The template grid of the creation form marks the selected template with `aria-pressed` and shows a line explaining that a second tap starts from an empty list. Not done: leaving the editor through the browser back gesture still drops changes without warning.

### 14. Visual inconsistencies

- Some icons are characters (←, ✕, ▸) while `lucide-react` is used elsewhere.
- Dark theme variables exist in `app/globals.css`, but components hardcode grays and white, so dark mode never applies.
- `hover:` styles stay visible after a tap on mobile.

Done (2026-12-20): the character icons (back arrow, remove cross, past-trips chevron, quantity steppers, the "+" in two template labels) are `lucide-react` icons, and the icon-only buttons that had no label now carry an `aria-label`. The "× 2" quantity on the Return tab stays as typography. Components use the theme tokens (`card`, `foreground`, `muted-foreground`, `border`, `input`, `destructive`) plus a new `canvas` token for page backgrounds, and dark mode follows the system setting by default. The Account page has an Appearance control (System, Light, Dark), stored per device in `localStorage`; a blocking script in `<head>` (`lib/theme.ts`) sets `data-theme` on `<html>` before the first paint, which `globals.css` and the `dark:` variant read. The status bar colour (`themeColor`) follows the header in both schemes. The brand blue and the green and red fills stay, with a lighter tone for blue and green text on dark backgrounds. Nothing was needed for `hover:`: Tailwind 4 only applies it under `@media (hover: hover)`, so it does not stick after a tap; the audit item predates the check. Side effect: light mode moves from Tailwind's slightly blue grays to shadcn's neutral grays, and input borders are a little lighter.

## Suggested order

1. Point 6 (a few CSS classes), then points 2 and 3, which touch the most frequent gesture: filling and checking the list.
2. Point 1 (one route per trip) and point 5 (screen layout), which are real projects.
