# Collaborative trip lists

Date : 2026-12-23 | Ticket : NO-REF
Statut : implémentation
Commit : 465d08b (implementation uncommitted on top)

Source plan: `docs/plans/collaborative-trips.md` (product decisions, data model, delivery order).
This spec covers plan steps 1 to 3. Step 4 (contacts) is a later spec.

## 1. Need

Bag Pack users pack for trips that are rarely solo (couple, family, friends). Today a trip
belongs to one user. Goal: the owner sends one link; the invitee opens it in the browser
(PWA, no install), signs up if needed and lands in the shared list, then everyone edits and
checks the same list. This is the product's intended differentiator, so the path from link
to list is kept to three screens at most.

Personas: the owner (creates the trip, invites), the member (joins through a link).

## 2. Functional requirements

| # | Requirement | In/Out | Business rule |
| --- | --- | --- | --- |
| E1 | A member can read a shared trip and its items | In | Access = owner or member; anyone else gets 404 (never 403, existence is not revealed) |
| E2 | A member can add, edit, delete items and toggle packed / brought back | In | One shared state per item, last write wins |
| E3 | Only the owner can change dates, delete the trip, create or revoke invites, remove a member | In | Member gets 404 on these actions |
| E4 | Items on a trip use the trip owner's categories, for owner and members | In | `categoryId` validated against the trip owner; members cannot create categories from a trip (no such UI today) |
| E5 | The owner creates an invite link and shares it | In | Link valid 7 days, reusable by several people; each "send" creates a new link; "disable" revokes every active link of the trip at once; only the token's SHA-256 is stored |
| E6 | Opening the link logged out leads to signup (or login), which joins the trip and lands in it | In | The invite token travels as a form field (no free return URL, so no open redirect); a value that is not a well-formed token is ignored; at most 3 screens: invite, signup, trip |
| E7 | Opening the link logged in shows the trip and owner, then joins on confirm | In | Joining twice is a no-op; the owner or an existing member opening the link goes straight to the trip |
| E8 | Expired, revoked or unknown link shows a clear message | In | Same message for the three cases |
| E9 | A member can leave a trip; the owner can remove a member | In | Owner cannot leave |
| E10 | The trip list shows shared trips with a "shared" badge | In | Grouping ongoing/upcoming/past unchanged |
| E11 | Members see changes from others without reloading | In | Refetch every ~10 s while a trip is open, plus on window focus; no websockets |
| E12 | The eve-of-departure reminder goes to the owner and every member | In | Push to every subscription of every participant |
| E13 | The owner gets a push "X joined your list" | In | Only if the owner has push subscriptions |
| E14 | Contacts / add without link | Out | Later spec (plan step 4) |
| E15 | "Who brings it" / assignee | Out | Ruled out by product decision |
| E16 | Guest access without account | Out | Account required (decision 2026-12-23) |
| E17 | Owner account deletion handling | Out | No account deletion exists yet; Trip -> User cascade stays |

Error cases: invalid token (E8), member hitting an owner-only route (E3, 404), removed member
with the trip open (next refetch drops it from the list, `TripView` redirects to `/`),
invite creation on a trip not owned (404).

## 3. Data

New models (plan, section "Data model"): `TripMember` (unique `tripId`+`userId`, cascade from
Trip and User) and `TripInvite` (`tokenHash` unique, `expiresAt`, `revokedAt`, cascade from Trip).

Rights: every trip route resolves access through one helper (owner, member, none). Owner-only
actions check "owner". Categories route accepts `?tripId=` and returns the trip owner's
categories when the caller has access.

`GET /api/trips` response per trip: drop `userId` and `reminderSentFor`; add `isOwner`,
`owner` `{ id, name, email }` and `members` `[{ id, name, email }]`. Participants'
emails are visible to the other participants (used as fallback when `name` is empty).

## 4. UX and interface

- Trip screen (`TripDetail`): a "Participants" button in the header opens a bottom sheet
  (same `BottomSheet` as the date picker). Sheet content: participants (owner first, then
  members, name or email); owner: "Send the invite link" (`navigator.share`, falling back to
  copying the link, then "Link copied"), "Disable existing links", "Remove" per member;
  member: "Leave trip". The invite is created when the owner opens the sheet, so the share
  call runs inside the tap (see Technical plan, "Share and user activation"). Date editing
  and trip deletion hidden for members (dates shown as plain text when set).
- `/join/[token]` page, outside the `(trips)` layout: trip name, owner name (never the
  owner's email: the page is readable by anyone holding the link), "Join" button;
  logged out: "Create an account" (primary) and "I already have an account".
- `TripCard`: "shared" badge when the trip has members or the viewer is not the owner.
- States: invite page loading, invalid link message, join error with retry. All text in
  `messages/fr.json`.

## 5. Integrations

| Service | Usage | Doc |
| --- | --- | --- |
| Web Push (`web-push`) | Reminders to all participants, "joined" push | `lib/notifications/web-push.ts` |
| Web Share API | Share the invite link | MDN `Navigator.share()` |
| Vercel Cron | Existing reminder cron, unchanged schedule | `vercel.json` |

## 6. Technical plan

### Existing to reuse (code-explorer, 2026-12-23)

- Trip page: `app/(trips)/trips/[tripId]/page.tsx:9` renders `TripView`; no per-trip fetch,
  `TripView.tsx:20` reads `useTrips()` (key `["trips"]`, `app/hooks/useTrips.ts:25-29`) and
  redirects to `/` when the trip is missing (`TripView.tsx:38-41`).
- Categories: `TripView.tsx:21-24` key `["categories"]` from `/api/categories`; same key read
  in `useTripMutations.ts:113`, `:200` and `TemplatesManager.tsx:26`. A trip-scoped query needs
  its own key (`["categories", tripId]`) and those two mutation reads must use it.
- Mutations: optimistic on `["trips"]` via `optimistic()` in `useTripMutations.ts:28-46`;
  deletes via `useDeferredDeletion.ts:57-76`.
- userId scoping to replace (all inline): `api/trips/route.ts:21` (GET), `:56` and `:70`
  (POST, stays owner-only), `api/trips/[tripId]/route.ts:36` (PATCH dates), `:76` (DELETE),
  `items/route.ts:21` and `:28-30` (category), `items/[itemId]/route.ts:50-52` (category),
  `:70` (PATCH), `:103` (DELETE), `packed/route.ts:26`, `brought-back/route.ts:26`,
  `api/categories/route.ts:12`.
- Stay personal, untouched: `api/items/route.ts`, `api/templates/**`, `lib/templates/queries.ts`,
  `api/push-subscriptions/route.ts`.
- Auth: `lib/auth/session.ts:9-11` private `hashToken` (SHA-256 hex), tokens from
  `randomBytes(32).toString("base64url")` (`:13-28`); `getCurrentUser` (`:39-49`),
  `getCurrentUserId` (`:51`); `lib/auth/api.ts:3` `unauthorized()`.
- `proxy.ts:4` exact-match `PUBLIC_PATHS`; `:24` redirects to `/login` without return path.
- `app/actions/auth.ts`: `login` (`:26-40`) and `signup` (`:42-62`) end with `redirect("/")`;
  form in `AuthForm.tsx:25-57` (`useActionState`), switch link hardcoded at `:72-77`;
  `app/login/page.tsx:6` and `app/signup/page.tsx:6` redirect logged-in users to `/`.
- Reminders: `lib/notifications/trip-reminders.ts:20-26` selects trips whose owner has
  subscriptions, `:33-35` owner's subscriptions only, `:71-76` marks `reminderSentFor` per trip
  once one push succeeds.
- Grouping: `lib/trips/status.ts:28-50`, client side in `TripSidebar.tsx:39`.
- Client types: `app/types/trips.ts:31-38`.
- Tests: none. `tsconfig.json:21-23` alias `@/*`; Prisma client in `app/generated/prisma`.

### Points of attention

- One route left on an inline `userId` filter either blocks members or leaks data.
- After joining, invalidate `["trips"]` before navigating to `/trips/:id`, otherwise
  `TripView` bounces the user to `/`.
- Reminder marking stays per trip: `reminderSentFor` is set once at least one push
  to any participant succeeded (a participant whose push failed is not retried).

## Proposed architecture

### Access layer (one approach)

`lib/trips/access.ts` exposes two things, and every trip route uses one of them:

- `accessibleTripsWhere(userId)`: a Prisma `TripWhereInput`,
  `{ OR: [{ userId }, { members: { some: { userId } } }] }`, for lists and nested filters.
- `getTripAccess(tripId, userId)`: one query, returns `{ role: "owner" | "member", ownerId }`
  or `null`. Routes answer 404 on `null`, and on `role !== "owner"` for owner-only actions.

Rejected: Postgres row-level security or a Prisma client extension that injects the filter.
Both hide the rule from the route that applies it and need per-request DB context; with
nine route files, an explicit call per route reviewed by tests is simpler and auditable.
The response shape lives in `lib/trips/serialize.ts` (`tripInclude`, `toTripDto`) so the
three routes returning a trip (list, create, date change) cannot drift.

### Auth with an invite

#### Approach 1: invite token through the auth forms (recommended)
`/signup?invite=<token>` and `/login?invite=<token>` pass the token to `AuthForm` as a hidden
field. The `signup` / `login` actions, after `createSession`, call
`joinTripByInvite(token, userId)` and redirect to the trip, or to `/join/<token>` when the
invite is no longer valid (the page then shows the invalid-link message).

**Files impacted**: `app/actions/auth.ts`, `AuthForm.tsx`, `app/login/page.tsx`,
`app/signup/page.tsx`, `proxy.ts`.
**For**: invite page, signup, trip: three screens; no free URL ever reaches `redirect()`,
so no open redirect to guard; the token is validated by shape before use.
**Against**: auth actions know about invites (one call, one redirect).

#### Approach 2: generic `next` return path
Actions accept `next` (relative path only) and redirect there; the user comes back to
`/join/<token>` logged in.
**For**: reusable for other deep links later.
**Against**: four screens (invite, signup, invite again, trip) unless the page joins during
its GET render, a write triggered by a prefetch or a reload; needs an open-redirect guard.

#### Recommendation
Approach 1: it meets the three-screen goal without a write in a GET, and removes the
open-redirect surface instead of guarding it.

### Share and user activation

`navigator.share()` requires transient user activation; iOS Safari drops it when the tap
handler first awaits a network call (creating the invite). So the invite is created when
the owner opens the participants sheet (`useMutation` fired on open), and the "Send the
invite link" button calls `navigator.share` synchronously with the ready URL. Fallback:
`navigator.clipboard.writeText` when `navigator.share` is missing or throws anything but
`AbortError`. Cost: one invite row per sheet opening by the owner, acceptable (rows expire).

### Joining from the client

`/join/[token]` shares the root `Providers` (`app/layout.tsx:65`), hence the React Query
cache. After a successful join, `queryClient.removeQueries({ queryKey: TRIPS_KEY })` (not
`invalidateQueries`: an inactive stale list would still report `isSuccess` and `TripView`
would bounce to `/`), then `router.replace(tripPath(tripId))`.

### Tests

#### Approach 1: Vitest on a real Postgres test database (recommended)
Route handlers are imported and called directly (`new NextRequest(...)`, params as a
resolved promise); `@/lib/auth/session` is mocked to choose the caller. Database
`bag_pack_test` on the docker Postgres (`localhost:5433`), created and migrated by a global
setup, truncated before each test; files run sequentially.
**For**: the risk is in the `where` clauses, which only a real database executes.
**Against**: needs `make db-start` before `npm test`; slower than pure unit tests (seconds).

#### Approach 2: Vitest with a mocked Prisma client
**For**: no database.
**Against**: asserts which arguments were passed to Prisma, not which rows come back; a
wrong `OR` filter passes.

#### Recommendation
Approach 1. UI (sheet, badge, join page, sync) has no component test framework; it is
verified manually with the scenarios in section 7 (`make dev`, two browsers).

### Sync

`useTrips` accepts query options; `TripView` passes `refetchInterval: 10_000` (paused in
background tabs by React Query's default `refetchIntervalInBackground: false`). Refetch on
focus is already React Query's default (`app/providers.tsx:17-27` sets no
`defaultOptions`), nothing to add.

### Notifications

Reminders: the trip query also selects members' subscriptions; recipients are owner plus
members, deduplicated by endpoint. "Joined": `joinTripByInvite` schedules
`notifyOwnerOfJoin(tripId, joinerId)` with `after()` (`next/server`, allowed in route
handlers and server functions) only when a membership row was actually created.

## 7. Test cases

Automated (A): Vitest, `npm test`. Manual (M): `make dev`, owner in one browser, member in a
private window.

| ID | Req | Given / When / Then | Type | Task |
| --- | --- | --- | --- | --- |
| T1 | E1 | Given trip X of A with member B. When B calls `GET /api/trips`, then X is listed with `isOwner: false`, `owner.id = A`, `members = [B]`, no `userId` / `reminderSentFor`. When stranger C calls it, X is absent | A | TK4 |
| T2 | E1 | Given stranger C. `POST /api/trips/X/items`, `PATCH .../items/I`, `PATCH .../packed`, `PATCH .../brought-back`, `DELETE .../items/I`, `GET /api/categories?tripId=X` all answer 404 | A | TK5, TK6 |
| T3 | E2 | Member B adds an item (201), renames it and moves it to one of A's categories (200), toggles packed and brought back (200), deletes it (204); the DB reflects each change | A | TK5 |
| T4 | E3 | Member B: `PATCH /api/trips/X` (dates) 404, `DELETE /api/trips/X` 404, `POST` and `DELETE /api/trips/X/invites` 404, `DELETE /api/trips/X/members/<another member>` 404. Owner A: same calls 200 / 204 / 201 / 204 / 204 | A | TK4, TK8 |
| T5 | E4 | Member B creates an item with a category of A: 201; with a category of B: 404. `GET /api/categories?tripId=X` as B returns A's categories | A | TK5, TK6 |
| T6 | E4 | `GET /api/categories` without `tripId` returns the caller's own categories (templates screen unchanged) | A | TK6 |
| T7 | E5 | Owner `POST /api/trips/X/invites`: 201, `path` matches `^/join/[A-Za-z0-9_-]{43}$`, `expiresAt` within one minute of now + 7 days; the stored `tokenHash` equals the SHA-256 hex of the token and no column holds the token | A | TK7, TK8 |
| T8 | E5 | Two users join with the same token: both become members. After owner `DELETE /api/trips/X/invites`, a third user joining gets 404 | A | TK7, TK8 |
| T9 | E6 | `signup` with a valid `invite`: user created, member of X, redirect `/trips/X`. With a revoked invite: user created, redirect `/join/<token>`. Without invite: redirect `/`. With `invite = "//evil.example"`: ignored, redirect `/`. `login` same four cases | A | TK9 |
| T10 | E6 | `proxy` on `/join/abc` without session cookie returns `NextResponse.next()` (no redirect); on `/trips/X` without cookie still redirects to `/login` | A | TK9 |
| T11 | E7 | `POST /api/invites/<token>` as B: 200 `{ tripId }`, one member row; again: 200, still one row; as owner A: 200, no member row | A | TK7, TK8 |
| T12 | E8 | Expired, revoked and unknown tokens: `findValidInvite` returns `null`, `POST /api/invites/<token>` returns 404 | A | TK7, TK8 |
| T13 | E9 | Member B `DELETE /api/trips/X/membership`: 204, X absent from B's list. Owner A same call: 404. Owner `DELETE /api/trips/X/members/B`: 204. Member B `DELETE /api/trips/X/members/<member D>`: 404 | A | TK8 |
| T14 | E10 | Shared trip shows the "Partagé" badge for owner and member; a trip without members shows none; grouping ongoing / upcoming / past unchanged | M | TK11 |
| T15 | E11 | B toggles an item; A sees it within ~10 s without reloading, and right away when A's window regains focus. A removes B while B has X open: B is sent back to `/` at the next refetch | M | TK12 |
| T16 | E12 | Trip departing tomorrow, owner and member each with one subscription: `sendPush` called for both endpoints, `reminderSentFor` set. Owner without subscription, member with one: still sent. Owner and member sharing one endpoint: one push | A | TK13 |
| T17 | E13 | New join: `after` called once and `notifyOwnerOfJoin(X, B)` pushes to each of A's subscriptions a title with B's name (email when `name` is null). Re-join or owner join: `after` not called | A | TK14 |
| T18 | E6, E7, E8 | Logged out, open the link: trip name and owner name, two buttons; "Create an account" then submit lands in the trip (3 screens). Logged in: "Join" lands in the trip. Owner opening the link: straight to the trip. Revoked link: invalid-link message | M | TK10 |
| T19 | E3, E5, E9 | Member: no date editing, no trip deletion, sheet shows participants and "Leave trip". Owner: sheet "Send the invite link" opens the share sheet on mobile, copies with "Link copied" on desktop; "Remove" drops the member | M | TK11 |
| T20 | regression | Owner creates a trip: `POST /api/trips` returns `isOwner: true`, `members: []`; owner flows (items, dates, delete) unchanged | A | TK4 |

## 8. MECE tasks

| ID | Task | Req | Status |
| --- | --- | --- | --- |
| TK1 | Vitest on a Postgres test database | infra | ✅ |
| TK2 | `TripMember` model and migration | E1 | ✅ |
| TK3 | Access helper `lib/trips/access.ts` | E1, E3 | ✅ |
| TK4 | Trip routes and response shape | E1, E3, E10 | ✅ |
| TK5 | Item routes for members, owner's categories | E1, E2, E4 | ✅ |
| TK6 | Trip-scoped categories, API and client cache key | E4 | ✅ (manual check pending) |
| TK7 | `TripInvite` model, migration, invite domain functions | E5, E7, E8 | ✅ (manual login check pending) |
| TK8 | Invite, join and membership API routes | E3, E5, E7, E8, E9 | ✅ |
| TK9 | Auth with an invite (proxy, forms, actions, pages) | E6 | ✅ |
| TK10 | `/join/[token]` page | E6, E7, E8 | ✅ (manual T18 pending) |
| TK11 | Trip screen sharing UI and "shared" badge | E3, E5, E9, E10 | ✅ (manual T14, T19 pending) |
| TK12 | Periodic refetch of an open trip | E11 | ✅ (manual T15 pending) |
| TK13 | Reminders to every participant | E12 | ✅ |
| TK14 | "X joined your list" push | E13 | ✅ |
| TK15 | API documentation | all | ✅ |

Order: TK1 to TK6 ship plan step 1 (no UI), TK7 to TK11 step 2, TK12 to TK14 step 3, TK15
last. Lines below refer to commit `465d08b`. Each task ends with `npx tsc --noEmit`,
`npm run lint` and `npm test` green (from TK1 on); not repeated in every Verification.

### TK1 : Vitest on a Postgres test database
- **Files**: `package.json`, `Makefile`, new `vitest.config.mts`, new `tests/setup/db-url.ts`,
  new `tests/setup/global-setup.ts`, new `tests/setup/per-test.ts`, new
  `tests/helpers/factories.ts`, new `tests/helpers/http.ts`, new `tests/smoke.test.ts`.
- **Anchor**: `package.json` scripts (`"lint": "eslint",` then `"prisma:migrate"`), no test
  framework; `Makefile` `lint:` target at the end; `docker-compose.yml` Postgres on
  `localhost:5433`, user/password `postgres`.
- **Target**:
  - `npm install -D vitest vite-tsconfig-paths`; script `"test": "vitest run"`; Makefile
    target `test: db-start` running `npm test` (add `test` to `.PHONY`).
  - `tests/setup/db-url.ts`: `export const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5433/bag_pack_test";`
  - `vitest.config.mts`: `plugins: [tsconfigPaths()]`, `test: { environment: "node",
    globalSetup: ["./tests/setup/global-setup.ts"], setupFiles: ["./tests/setup/per-test.ts"],
    fileParallelism: false, env: { DATABASE_URL: TEST_DATABASE_URL } }`.
  - Global setup: parse the URL, refuse to run (throw) unless the database name ends with
    `_test`; connect with `pg` `Client` to the `postgres` database, `CREATE DATABASE` if
    `SELECT 1 FROM pg_database WHERE datname = $1` finds nothing; then
    `execSync("npx prisma migrate deploy", { env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL }, stdio: "inherit" })`.
  - `per-test.ts`: `beforeEach` runs `prisma.$executeRawUnsafe('TRUNCATE TABLE "users" CASCADE')`
    (cascades to every table); `afterAll` `prisma.$disconnect()`; global
    `vi.mock("next/server", async (importOriginal) => ({ ...(await importOriginal<typeof import("next/server")>()), after: vi.fn() }))`
    so request-scoped `after()` is a recorder in tests.
  - `factories.ts`: `createUser({ email, name? })` (passwordHash `"x"`),
    `createTrip(ownerId, { name?, startDate? })`, `createCategory(userId, name)`,
    `createItem(tripId, { name?, categoryId? })`. `addMember` is added in TK2.
  - `http.ts`: `jsonRequest(url, method, body?)` returning a `NextRequest`;
    `params<T>(value: T) => ({ params: Promise.resolve(value) })`.
  - Session mocking convention, written at the top of each route test file:
    `vi.mock("@/lib/auth/session", () => ({ getCurrentUserId: vi.fn(), getCurrentUser: vi.fn(), createSession: vi.fn(), deleteSession: vi.fn() }))`,
    then `const actAs = (id: string | null) => vi.mocked(getCurrentUserId).mockResolvedValue(id)`.
- **Steps**: 1. install and script; 2. db-url and config; 3. global setup; 4. per-test
  setup; 5. helpers; 6. smoke test (create a user, `prisma.user.count()` is 1; a second test
  sees 0, proving the truncation); 7. Makefile target.
- **Out of scope**: React component tests (no jsdom, no Testing Library); CI.
- **Verification**: `make db-start && npm test`: 2 passing tests, database `bag_pack_test`
  exists (`docker compose exec db psql -U postgres -lqt | grep bag_pack_test`); with
  `TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5433/bag_pack npm test`, the
  run aborts before any test with the `_test` guard message.

### TK2 : `TripMember` model and migration
- **Files**: `prisma/schema.prisma`, new `prisma/migrations/<timestamp>_add_trip_members/`,
  `tests/helpers/factories.ts`.
- **Anchor**: `prisma/schema.prisma` `model User` relations block ending
  `pushSubscriptions PushSubscription[]`; `model Trip` with `items PackingListItem[]`.
- **Target**: model exactly as in `docs/plans/collaborative-trips.md` "Data model"
  (`TripMember`: `id` cuid, `tripId` + relation to `Trip` `onDelete: Cascade`, `userId` +
  relation to `User` `onDelete: Cascade`, `createdAt`, `@@unique([tripId, userId])`,
  `@@index([userId])`, `@@map("trip_members")`). Back relations: `User.tripMemberships TripMember[]`,
  `Trip.members TripMember[]`. Factory `addMember(tripId, userId)`.
- **Steps**: 1. edit schema; 2. `make db-start && npx prisma migrate dev --name add_trip_members`
  (generates client); 3. factory.
- **Out of scope**: `TripInvite` (TK7); any route change.
- **Verification**: `npx prisma validate` OK; migration SQL creates `trip_members` with the
  unique index on `("tripId", "userId")` and both FKs `ON DELETE CASCADE`; `npm test` green
  (global setup applies the migration to the test DB).

### TK3 : Access helper `lib/trips/access.ts`
- **Files**: new `lib/trips/access.ts`, new `tests/lib/access.test.ts`.
- **Anchor**: new file. Pattern to replace: `prisma.trip.findFirst({ where: { id: tripId, userId } })`
  in `app/api/trips/[tripId]/route.ts:36`.
- **Target**:
  ```ts
  import type { Prisma } from "@/app/generated/prisma/client";
  export type TripRole = "owner" | "member";
  export interface TripAccess { role: TripRole; ownerId: string }
  export function accessibleTripsWhere(userId: string): Prisma.TripWhereInput
  // { OR: [{ userId }, { members: { some: { userId } } }] }
  export async function getTripAccess(tripId: string, userId: string): Promise<TripAccess | null>
  // findFirst({ where: { id: tripId, ...accessibleTripsWhere(userId) }, select: { userId: true } })
  ```
- **Steps**: 1. write the module; 2. tests: owner gets `{ role: "owner", ownerId: A }`,
  member gets `{ role: "member", ownerId: A }`, stranger gets `null`, unknown trip id gets
  `null`; `prisma.trip.findMany({ where: accessibleTripsWhere(B) })` returns only trips B
  owns or is a member of.
- **Out of scope**: using it in routes (TK4 to TK6).
- **Verification**: `npm test -- tests/lib/access.test.ts`: 5 passing.

### TK4 : Trip routes and response shape
- **Files**: new `lib/trips/serialize.ts`, `app/api/trips/route.ts`,
  `app/api/trips/[tripId]/route.ts`, `app/types/trips.ts`, `app/hooks/useTripMutations.ts`,
  new `tests/api/trips.test.ts`.
- **Anchor**: `app/api/trips/route.ts:20-29` (`findMany({ where: { userId }, include: { items: … } })`),
  `:83-88` (POST `include`); `app/api/trips/[tripId]/route.ts:36` (PATCH lookup),
  `:48-53` (PATCH `include`), `:76` (DELETE lookup); `app/types/trips.ts:31-38` (`Trip`);
  `useTripMutations.ts:57` (`const tempTrip: Trip = { id: tempId, ...vars, items: [] };`).
- **Target**:
  - `serialize.ts`: `tripInclude` = items (same include and order as today) +
    `user: { select: { id, name, email } }` + `members: { select: { user: { select: { id, name, email } } }, orderBy: { createdAt: "asc" } }`,
    `satisfies Prisma.TripInclude`; `toTripDto(trip, viewerId)` drops `userId`,
    `reminderSentFor`, `user`, `members` and adds `isOwner: trip.userId === viewerId`,
    `owner: trip.user`, `members: trip.members.map((m) => m.user)`.
  - GET list: `where: accessibleTripsWhere(userId)`, `include: tripInclude`, mapped with
    `toTripDto`. POST: unchanged rules (owner-only template lookup `:56`, `userId` on create
    `:70`), response through `tripInclude` / `toTripDto`. PATCH dates and DELETE:
    `getTripAccess`; `null` or `role !== "owner"` → existing 404 `{ error: "Trip not found" }`;
    PATCH response through `tripInclude` / `toTripDto`.
  - Client types: `export interface Participant { id: string; name: string | null; email: string }`;
    `Trip` gains `isOwner: boolean; owner: Participant; members: Participant[]`.
    Temp trip: `{ id: tempId, ...vars, items: [], isOwner: true, owner: { id: "", name: null, email: "" }, members: [] }`
    (the placeholder owner is never displayed: the participants sheet needs a saved trip).
- **Steps**: 1. serializer; 2. GET; 3. POST response; 4. PATCH; 5. DELETE; 6. client
  types and temp trip; 7. tests T1, T4 (dates, delete parts), T20.
- **Out of scope**: item and category routes; UI use of the new fields (TK11).
- **Verification**: `npm test -- tests/api/trips.test.ts` green on T1, T4 (PATCH, DELETE
  as member 404, as owner 200 / 204), T20; `npx tsc --noEmit` clean (temp trip compiles).

### TK5 : Item routes for members, owner's categories
- **Files**: `app/api/trips/[tripId]/items/route.ts`,
  `app/api/trips/[tripId]/items/[itemId]/route.ts`,
  `app/api/trips/[tripId]/items/[itemId]/packed/route.ts`,
  `app/api/trips/[tripId]/items/[itemId]/brought-back/route.ts`, new `tests/api/items.test.ts`.
- **Anchor**: `items/route.ts:21` (`findFirst({ where: { id: tripId, userId } })`) and
  `:26-30` (category `where: { id: categoryId, userId }`); `items/[itemId]/route.ts:48-53`
  (category check on `userId`), `:69-71` and `:102-104`
  (`where: { id: itemId, tripId, trip: { userId } }`); `packed/route.ts:24-27` and
  `brought-back/route.ts:24-27` (same item filter, comment "belongs to a trip of the current user").
- **Target**: every handler calls `getTripAccess(tripId, userId)` where it looked up the trip
  or item (after body validation, so 400s keep their order); `null` → the 404 the handler
  returns today (`Trip not found` for create, `Item not found` for the others). Item lookups
  become `where: { id: itemId, tripId }`. Category checks use `userId: access.ownerId`; in
  PATCH item, the access check moves before the category check. Comments updated to
  "belongs to a trip the user can access".
- **Steps**: one step per file (4), then tests T2 (item parts), T3, T5 (item parts).
- **Out of scope**: `app/api/items/route.ts` (personal item templates, stays per user).
- **Verification**: `npm test -- tests/api/items.test.ts` green; `grep -rn "trip: { userId }\|id: tripId, userId" app/api`
  prints nothing.

### TK6 : Trip-scoped categories, API and client cache key
- **Files**: `app/api/categories/route.ts`, `app/components/trips/TripView.tsx`,
  `app/hooks/useTripMutations.ts`, new `tests/api/categories.test.ts`.
- **Anchor**: `app/api/categories/route.ts:6-15` (`GET()` with `where: { userId }`);
  `TripView.tsx:21-24` (`queryKey: ["categories"]`, `fetchJson("/api/categories")`);
  `useTripMutations.ts:113` and `:200` (`getQueryData<Category[]>(["categories"])`).
- **Target**: `GET(req: NextRequest)`: if `tripId` search param is present,
  `getTripAccess` → `null` → 404 `{ error: "Trip not found" }`, else categories of
  `access.ownerId`; without `tripId`, unchanged. `TripView`: `queryKey: ["categories", id]`,
  url ``/api/categories?tripId=${encodeURIComponent(id)}``, `enabled: !id.startsWith("temp-")`
  (a trip being created has no server id yet). Mutations read
  `["categories", vars.tripId]` (add item) and `["categories", tripId]` (update item).
  `TemplatesManager.tsx:26` keeps `["categories"]`.
- **Steps**: 1. route; 2. TripView query; 3. the two mutation reads; 4. tests T2
  (categories part), T5 (categories part), T6.
- **Out of scope**: `POST /api/categories`; category creation from a trip (none exists).
- **Verification**: `npm test -- tests/api/categories.test.ts` green; manual: as owner,
  add an item with a category on a trip, it appears in its group immediately (optimistic
  category lookup still works).

### TK7 : `TripInvite` model, migration, invite domain functions
- **Files**: `prisma/schema.prisma`, new migration `<timestamp>_add_trip_invites`, new
  `lib/auth/token.ts`, `lib/auth/session.ts`, new `lib/trips/invites.ts`, new
  `tests/lib/invites.test.ts`, `tests/helpers/factories.ts`.
- **Anchor**: `lib/auth/session.ts:9-11` (private `hashToken`) and `:14`
  (`randomBytes(32).toString("base64url")`); schema `model Trip` (after TK2).
- **Target**:
  - `TripInvite` exactly as in the plan's "Data model" (`tokenHash` unique, `createdById`,
    `expiresAt`, `revokedAt?`, `@@index([tripId])`, `@@map("trip_invites")`, cascade from
    Trip); back relation `Trip.invites TripInvite[]`.
  - `lib/auth/token.ts`: `generateToken(): string` (32 random bytes, base64url) and
    `hashToken(token): string` (SHA-256 hex), moved from `session.ts`, which imports them.
  - `lib/trips/invites.ts`:
    `INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000`;
    `isInviteToken(value: unknown): value is string` (`/^[A-Za-z0-9_-]{43}$/`);
    `createInvite(tripId, createdById): Promise<{ token: string; expiresAt: Date }>`;
    `revokeInvites(tripId): Promise<void>` (`updateMany` where `revokedAt: null`, set now);
    `findValidInvite(token): Promise<{ tripId: string; tripName: string; ownerId: string; ownerName: string | null } | null>`
    (shape check, then `tokenHash`, `revokedAt: null`, `expiresAt: { gt: new Date() }`);
    `joinTripByInvite(token, userId): Promise<{ tripId: string; joined: boolean } | null>`:
    `null` if no valid invite; owner → `{ joined: false }`; else
    `tripMember.createMany({ data: [{ tripId, userId }], skipDuplicates: true })`,
    `joined = count === 1`.
  - Factory `createInvite`-style helper for expired / revoked rows (`createInviteRow(tripId, ownerId, { expiresAt?, revokedAt? })`).
- **Steps**: 1. schema and `npx prisma migrate dev --name add_trip_invites`; 2. token module
  and session refactor; 3. invites module; 4. tests T7 (domain part), T8 (domain part),
  T11 (domain part), T12 (domain part).
- **Out of scope**: routes (TK8); the push on join (TK14).
- **Verification**: `npm test -- tests/lib/invites.test.ts` green; login still works
  manually after the token refactor (`make dev`, log out, log in).

### TK8 : Invite, join and membership API routes
- **Files**: new `app/api/trips/[tripId]/invites/route.ts`, new
  `app/api/invites/[token]/route.ts`, new `app/api/trips/[tripId]/members/[userId]/route.ts`,
  new `app/api/trips/[tripId]/membership/route.ts`, new `tests/api/sharing.test.ts`.
- **Anchor**: new files; follow the handler skeleton of `app/api/trips/[tripId]/route.ts:66-92`
  (auth, `await params`, try/catch with `console.error` and 500).
- **Target**:
  - `POST /api/trips/[tripId]/invites`: owner only (else 404 `Trip not found`) → 201
    `{ path: "/join/<token>", expiresAt }`. `DELETE`: owner only → `revokeInvites` → 204.
  - `POST /api/invites/[token]`: `joinTripByInvite(token, userId)`; `null` → 404
    `{ error: "Invite not found" }`; else 200 `{ tripId }`.
  - `DELETE /api/trips/[tripId]/members/[userId]`: owner only → `tripMember.deleteMany({ where: { tripId, userId } })`;
    count 0 → 404 `Member not found`; else 204.
  - `DELETE /api/trips/[tripId]/membership`: caller must be a member (`role === "member"`,
    else 404 `Trip not found`) → delete own row → 204.
- **Steps**: one step per route (4), then tests T4 (invites, members parts), T7, T8, T11,
  T12, T13 through the routes.
- **Out of scope**: listing invites; per-invite revocation.
- **Verification**: `npm test -- tests/api/sharing.test.ts` green;
  `curl -s -o /dev/null -w "%{http_code}" -X POST localhost:3000/api/invites/x` without
  cookie → 401 (proxy).

### TK9 : Auth with an invite (proxy, forms, actions, pages)
- **Files**: `proxy.ts`, `app/components/auth/AuthForm.tsx`, `app/actions/auth.ts`,
  `app/login/page.tsx`, `app/signup/page.tsx`, new `tests/actions/auth.test.ts`, new
  `tests/proxy.test.ts`.
- **Anchor**: `proxy.ts:4` (`const PUBLIC_PATHS = ["/login", "/signup"];`) and `:13-16`;
  `AuthForm.tsx:12-14` (`Props { mode }`), `:72-77` (switch link `href`);
  `app/actions/auth.ts:38-39` and `:60-61` (`await createSession(...); redirect("/");`);
  `login/page.tsx:5-7`, `signup/page.tsx:5-7` (`if (await getCurrentUser()) redirect("/");`).
- **Target**:
  - `proxy.ts`: `const PUBLIC_PREFIXES = ["/join/"];` checked with `startsWith` next to the
    cron prefix.
  - `AuthForm`: prop `invite?: string`; when set, `<input type="hidden" name="invite" value={invite} />`
    and the switch link keeps it: ``${mode === "login" ? "/signup" : "/login"}${invite ? `?invite=${invite}` : ""}``.
  - Actions: `const invite = formData.get("invite")`; after `createSession`, if
    `isInviteToken(invite)`: `const joined = await joinTripByInvite(invite, user.id)`;
    `redirect(joined ? tripPath(joined.tripId) : \`/join/${invite}\`)`; else `redirect("/")`.
    `redirect` stays outside any try/catch.
  - Pages: `searchParams: Promise<{ invite?: string | string[] }>`; `token = isInviteToken(invite) ? invite : undefined`;
    logged in → `redirect(token ? \`/join/${token}\` : "/")`; render `<AuthForm mode=… invite={token} />`.
- **Steps**: 1. proxy; 2. AuthForm; 3. login action; 4. signup action; 5. both pages;
  6. tests T9 (mock `next/navigation` `redirect` to throw `new Error("REDIRECT:" + url)`,
  session mocked, real DB) and T10 (call `proxy(new NextRequest("http://localhost/join/abc"))`,
  assert no `location` header).
- **Out of scope**: generic return path for other deep links; proxy redirect to `/login`
  keeps no return path.
- **Verification**: `npm test -- tests/actions tests/proxy.test.ts` green.

### TK10 : `/join/[token]` page
- **Files**: new `app/join/[token]/page.tsx`, new `app/components/trips/JoinTripView.tsx`,
  `messages/fr.json`.
- **Anchor**: new files; layout pattern of `AuthForm.tsx:24-28` (centered card, safe-area
  padding); `messages/fr.json` top-level keys (add `join`).
- **Target**:
  - Server page: `const { token } = await params`; `invite = await findValidInvite(token)`;
    `user = await getCurrentUser()`. No invite → render the invalid state. User with
    `getTripAccess(invite.tripId, user.id)` not null → `redirect(tripPath(invite.tripId))`.
    Else `<JoinTripView token tripName ownerName loggedIn={!!user} />`.
  - `JoinTripView` (client): title with the trip name, "Liste partagée par {owner}" when
    `ownerName` is set (else a sentence without name). Logged out: `Link` to
    `/signup?invite=<token>` (primary) and `/login?invite=<token>`. Logged in: "Rejoindre"
    button → `sendJson<{ tripId: string }>(\`/api/invites/${token}\`, "POST")`, pending state,
    on success `queryClient.removeQueries({ queryKey: TRIPS_KEY })` then
    `router.replace(tripPath(tripId))`; on error an inline message and the button stays to
    retry.
  - `fr.json` `join`: `title` ("Rejoindre « {name} »"), `sharedBy` ("Liste partagée par {name}"),
    `sharedNoName` ("On t'invite à préparer ce voyage ensemble."), `createAccount`
    ("Créer un compte"), `haveAccount` ("J'ai déjà un compte"), `joinButton` ("Rejoindre"),
    `joinError` ("Impossible de rejoindre la liste. Réessaie."), `invalidTitle`
    ("Lien invalide"), `invalidBody` ("Ce lien a expiré ou a été désactivé. Demande un nouveau lien à la personne qui t'a invité."),
    `backHome` ("Retour à l'accueil").
- **Steps**: 1. messages; 2. page; 3. client view.
- **Out of scope**: auth forms (TK9); push on join (TK14).
- **Verification**: T18 manually (`make dev`; create a link with
  `curl -X POST` as owner cookie or through TK11's UI once done; revoke with `DELETE`).

### TK11 : Trip screen sharing UI and "shared" badge
- **Files**: new `app/components/trips/ParticipantsSheet.tsx`,
  `app/components/trips/TripDetail.tsx`, `app/components/trips/TripView.tsx`,
  `app/hooks/useTripMutations.ts`, `app/components/trips/TripCard.tsx`, `messages/fr.json`.
- **Anchor**: `TripDetail.tsx:89-108` (`Props`), `:198-208` (dates button), `:210-217`
  (delete button), `:319-324` (`DateRangeSheet`); `TripView.tsx:46-72` (`<TripDetail …/>`);
  `useTripMutations.ts:212-219` (returned object); `TripCard.tsx:32-34` (trip name `<p>`).
- **Target**:
  - Mutations: `createInviteMutation` (POST invites, returns `{ path, expiresAt }`, no
    optimistic update), `revokeInvitesMutation` (DELETE invites, `meta.errorNotice: "saveChange"`),
    `removeMemberMutation({ tripId, userId })` (optimistic removal from `trip.members`),
    `leaveTripMutation(tripId)` (DELETE membership; on success remove the trip from
    `TRIPS_KEY` cache and invalidate).
  - `ParticipantsSheet` props: `open`, `onOpenChange`, `trip`, `inviteUrl: string | null`,
    `onRevokeInvites`, `onRemoveMember(member)`, `onLeave()`. List: owner (label "organisateur"),
    then members, display `name ?? email`. Owner: "Envoyer le lien d'invitation" button,
    disabled until `inviteUrl`; on click, synchronously `navigator.share({ title, url })`
    if available, `AbortError` ignored, other errors and missing API →
    `navigator.clipboard.writeText(url)` and "Lien copié" for 3 s; "Désactiver les liens"
    button; "Retirer" per member. Member: "Quitter le voyage".
  - `TripView`: sheet state; on open as owner, `createInviteMutation.mutate(trip.id)` and
    `inviteUrl = new URL(data.path, window.location.origin).toString()`; leave →
    `backToList()` then `leaveTripMutation.mutate(trip.id)`.
  - `TripDetail`: header gets a `Users` icon button (lucide) with `aria-label` and the
    participant count when shared, visible to everyone except on a `temp-` trip; dates
    button only when `trip.isOwner`, otherwise the dates label as plain text when set;
    delete button only when `trip.isOwner`.
  - `TripCard`: "Partagé" badge (small pill next to the name) when
    `trip.members.length > 0 || !trip.isOwner`.
  - `fr.json`: `tripDetail.participants`, and a `participants` namespace: `title`, `owner`,
    `sendLink`, `shareTitle` ("Préparons « {name} » ensemble"), `linkCopied`, `disableLinks`,
    `remove`, `leave`; `tripCard.shared` ("Partagé").
- **Steps**: 1. messages; 2. mutations; 3. sheet; 4. TripDetail changes; 5. TripView wiring;
  6. TripCard badge.
- **Out of scope**: confirmation dialogs for remove / leave (not in spec); contacts.
- **Verification**: T14 and T19 manually; `npx tsc --noEmit` and `npm run lint` clean.

### TK12 : Periodic refetch of an open trip
- **Files**: `app/hooks/useTrips.ts`, `app/components/trips/TripView.tsx`.
- **Anchor**: `useTrips.ts:14` (`export function useTrips() {`) and `:25-29`;
  `TripView.tsx:20` (`const { data: trips, isSuccess } = useTrips();`).
- **Target**: `useTrips(options?: { refetchInterval?: number })` spreads it into `useQuery`;
  `TripView` calls `useTrips({ refetchInterval: 10_000 })` with a constant
  `TRIP_SYNC_INTERVAL_MS = 10_000` and a comment (shared trips, no websockets on Vercel).
- **Steps**: 1. hook option; 2. TripView call.
- **Out of scope**: refetch on the trip list screen; websockets.
- **Verification**: T15 manually; in devtools Network, `/api/trips` every ~10 s while a
  trip is open and the tab visible, none when the tab is hidden.

### TK13 : Reminders to every participant
- **Files**: `lib/notifications/trip-reminders.ts`, new `tests/lib/trip-reminders.test.ts`.
- **Anchor**: `trip-reminders.ts:20-39` (query with `user: { pushSubscriptions: { some: {} } }`
  and `user.pushSubscriptions` select), `:57-58` (`trip.user.pushSubscriptions.map`).
- **Target**: `where` adds `OR` on recipients:
  `{ OR: [{ user: { pushSubscriptions: { some: {} } } }, { members: { some: { user: { pushSubscriptions: { some: {} } } } } }] }`
  combined with the existing `reminderSentFor` `OR` through `AND`. Select also
  `members: { select: { user: { select: { pushSubscriptions: {…same} } } } }`. New exported
  `reminderTargets(trip)`: owner and members' subscriptions, deduplicated by `endpoint`.
  Marking rule unchanged (`results.includes("sent")`). Header comment updated
  ("one notification per device of every participant").
- **Steps**: 1. query; 2. `reminderTargets`; 3. loop uses it; 4. tests T16 with
  `vi.mock("@/lib/notifications/web-push", …)` (`sendPush` returning `"sent"`) and
  `vi.mock("next-intl/server", () => ({ getTranslations: async () => (key: string) => key }))`,
  `now` passed so tomorrow is deterministic.
- **Out of scope**: cron schedule; per-participant retry.
- **Verification**: `npm test -- tests/lib/trip-reminders.test.ts` green.

### TK14 : "X joined your list" push
- **Files**: new `lib/notifications/trip-joined.ts`, `lib/trips/invites.ts`,
  `messages/fr.json`, new `tests/lib/trip-joined.test.ts`, `tests/lib/invites.test.ts`.
- **Anchor**: `joinTripByInvite` in `lib/trips/invites.ts` (TK7); push sending pattern
  `trip-reminders.ts:57-68` (send, delete expired subscriptions with `deleteMany`).
- **Target**: `notifyOwnerOfJoin(tripId, joinerId): Promise<void>`: loads trip name, owner's
  subscriptions, joiner `name ?? email`; message `{ title: t("tripJoined.title", { name }), body: t("tripJoined.body", { trip }), url: tripPath(tripId), tag: \`trip-joined-${tripId}-${joinerId}\` }`;
  sends to each subscription, deletes expired ones; never throws (errors logged with
  `console.error`, a join must not fail on a push). In `joinTripByInvite`, when
  `joined === true`: `after(() => notifyOwnerOfJoin(tripId, userId))`. `fr.json`
  `notifications.tripJoined`: `title` ("{name} a rejoint ta liste"), `body` ("« {trip} » se prépare à plusieurs.").
- **Steps**: 1. messages; 2. notifier; 3. call from `joinTripByInvite`; 4. tests T17
  (`after` is the global recorder from TK1: assert called once on new join and not on
  re-join / owner; call its callback and assert `sendPush` targets).
- **Out of scope**: notifying other members.
- **Verification**: `npm test -- tests/lib/trip-joined.test.ts tests/lib/invites.test.ts` green.

### TK15 : API documentation
- **Files**: `API.md`.
- **Anchor**: `API.md:3` ("resources owned by another user return `404`") and the Trips
  section.
- **Target**: access rule (owner or member, else 404; owner-only actions listed); new
  `GET /api/trips` fields (`isOwner`, `owner`, `members`); `GET /api/categories?tripId=`;
  the four new endpoints with bodies, responses and status codes as in TK8.
- **Steps**: 1. access paragraph; 2. trips fields; 3. categories; 4. sharing endpoints.
- **Out of scope**: README.
- **Verification**: every route under `app/api` (`find app/api -name route.ts`) has a
  section in `API.md`.

### Implementation deviations

| Task | Deviation | Reason |
| --- | --- | --- |
| TK1 | `vitest@^4` instead of the latest 5.x | Vitest 5 needs `@types/node` >= 22, the project pins `^20`; 4.1 accepts it |
| TK1 | No `vite-tsconfig-paths`: `resolve: { tsconfigPaths: true }` in `vitest.config.mts` | Vite resolves tsconfig paths natively and warns when the plugin is used |
| TK1 | `tests/setup/db-url.mjs` (plain ESM) instead of `db-url.ts` | The config loader warns on extensionless TS imports from `vitest.config.mts` |
| TK2 | `npx prisma generate` after `migrate dev`; dev DB URL passed inline | Prisma 7 `migrate dev` no longer generates the client; `.env` is closed to the agent |
| TK4 | `toTripDto` lists the exposed fields instead of omitting the internal ones | A column added later cannot leak by default; no unused destructured variable |
| TK5 | PATCH item: category type still checked with the 400s, category existence checked after access | Keeps every 400 before any 404, as the task asks |
| TK8 | The `curl` check (join API without cookie → 401) is a unit test of `proxy` in `tests/proxy.test.ts` | Same assertion without a running server |
| TK11 | "Disable links" also creates a fresh invite once the revocation succeeds | The link already prepared in the open sheet is revoked too; "Send" would otherwise share a dead link |
| TK11 | Participants button shows the count (owner + members) only when the trip is shared | Spec: "participant count when shared" |
| TK13 | T16 "shared endpoint" case tested on `reminderTargets` directly | `endpoint` is unique in the database, so two participants cannot hold the same row; the dedup is a guard on the merge |
| TK15 | `API.md` also documents pre-existing routes that had no section (`GET /api/trips`, trip and item `PATCH`/`DELETE`, categories) and fixes `categoryId` (optional) on item creation | The verification requires a section for every `route.ts` |

### Pending manual checks (`make dev`, owner in one browser, member in a private window)

| Check | Task | Status |
| --- | --- | --- |
| Owner adds an item with a category: it shows in its group right away | TK6 | not run |
| Log out, log in after the token refactor | TK7 | not run |
| T18: invite page logged out / logged in / owner / revoked link | TK10 | not run |
| T14 and T19: "Partagé" badge, member sees no date editing or deletion, share sheet on mobile, copy on desktop, remove and leave | TK11 | not run |
| T15: changes from the other browser within ~10 s and on focus; removed member sent back to `/` | TK12 | not run |
| `next build` (blocked in the agent sandbox: native SWC binary and `.env` files) | all | not run |

## 9. Decisions and clarifications

| Date | Question / Decision | Answer |
| --- | --- | --- |
| 2026-11-23 | Product decisions (link first, shared state, no assignee, owner-only dates) | See plan |
| 2026-12-23 | Invitee must have an account? | Yes, short signup then straight into the trip |
| 2026-12-23 | Invite link lifetime | 7 days, reusable, revocable by the owner |
| 2026-12-23 | Scope of this spec | Plan steps 1 to 3; contacts (step 4) in a later spec |
| 2026-12-24 | Participants' emails visible to other participants (fallback when no name)? | Yes |
| 2026-12-24 | Reminder marking with several recipients | Trip marked sent once one push to any participant succeeds; no retry for the others |
| 2026-12-24 | Return after auth (phase 2 proposal, to confirm) | Invite token as a form field instead of a generic `next` URL: 3 screens, no open redirect; E6 updated |
| 2026-12-24 | Participants and share UI (phase 2 proposal, to confirm) | Bottom sheet; invite created on sheet opening so `navigator.share` keeps the user activation on iOS |
| 2026-12-24 | Revocation granularity (phase 2 proposal, to confirm) | "Disable links" revokes all active links of the trip; no per-link list |
| 2026-12-24 | Owner shown on the public join page (phase 2 proposal, to confirm) | Name only, never the email |
| 2026-12-24 | Test strategy (phase 2 proposal, to confirm) | Vitest against a real Postgres test database `bag_pack_test`; UI checked manually |

## 10. History

| Date | Phase | Description |
| --- | --- | --- |
| 2026-12-23 | Exploration + clarification | Spec created from the plan and the code-explorer report |
| 2026-12-24 | Clarification | Hypotheses validated by the developer; status -> planification |
| 2026-12-24 | Planning | Architecture, 20 test cases, 15 tasks written against 465d08b; status -> implémentation |
| 2026-12-24 | Implementation | TK1 to TK15 coded, 73 automated tests green; manual checks pending, status stays implémentation |
