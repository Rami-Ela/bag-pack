# Collaborative trip lists: implementation plan

Status: planned, not started (2026-11-23, checked against the code on 2026-12-23)

Goal: the product's differentiator is packing together from a single link, opened in the
browser with no app install. Every step is judged on how few screens separate a click on the
link from the shared list.

Let users share a trip's packing list with other users, starting with an invite link.
"Friends" come later, derived from past shares.

## Decisions

| Topic | Decision | Why |
| --- | --- | --- |
| Delivery order | Invite link first, contacts later | Works even if the invitee has no account yet; no lookup by email (does not reveal who is registered) |
| Friend system | No friend requests: contacts = people you already shared a trip with | Fewer screens; a friend list is useless without sharing |
| Packed state | One shared checkbox for all members | Simplicity |
| "Who brings it" (assignee) | Never, not even later | Keep the feature simple |
| Trip dates | Owner only | Dates drive reminders and item quantities |
| Trip templates | Stay personal | Out of sharing scope |
| Invitee account | Required: short signup, then straight into the trip | Reuses the existing auth, reminders and permissions; a guest access mode would be a new access path to secure |
| Invite link lifetime | 7 days, reusable by several people, revocable by the owner | One link for the whole family; a leaked link dies on its own |

## Permissions

| Action | Owner | Member |
| --- | --- | --- |
| View the trip and its items | Yes | Yes |
| Add, edit, delete items | Yes | Yes |
| Toggle packed / brought back | Yes | Yes |
| Change dates | Yes | No |
| Delete the trip | Yes | No |
| Create or revoke an invite link | Yes | No |
| Remove a member | Yes | No |
| Leave the trip | No | Yes |

On a shared trip, members pick from the **owner's** categories (categories are per user).

## Data model

```prisma
// Trip.userId stays the owner; members are the other users with access.
model TripMember {
  id        String   @id @default(cuid())
  tripId    String
  trip      Trip     @relation(fields: [tripId], references: [id], onDelete: Cascade)
  userId    String
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  createdAt DateTime @default(now())

  @@unique([tripId, userId])
  @@index([userId])
  @@map("trip_members")
}

// Only the token's SHA-256 is stored, like Session.
model TripInvite {
  id          String    @id @default(cuid())
  tripId      String
  trip        Trip      @relation(fields: [tripId], references: [id], onDelete: Cascade)
  tokenHash   String    @unique
  createdById String
  expiresAt   DateTime
  revokedAt   DateTime?
  createdAt   DateTime  @default(now())

  @@index([tripId])
  @@map("trip_invites")
}
```

## Delivery plan

Each step ships and can be tested on its own.

### 1. Access layer (no UI)

- Add `TripMember` (migration).
- `lib/trips/access.ts`: one helper deciding which trips a user can read/edit (owner or member)
  and which they own. Every route under `app/api/trips/**` goes through it, replacing the
  `trip: { userId }` / `{ id, userId }` filters in these 6 route files:
  `trips/route.ts`, `trips/[tripId]/route.ts`, `trips/[tripId]/items/route.ts`,
  `trips/[tripId]/items/[itemId]/route.ts` (PATCH and DELETE),
  `trips/[tripId]/items/[itemId]/packed/route.ts`,
  `trips/[tripId]/items/[itemId]/brought-back/route.ts`.
- Categories on a trip are the trip owner's. Item create (`items/route.ts`, category check on
  `userId`) and item edit (`items/[itemId]/route.ts`, same check, added with "edit item name
  and category") must validate `categoryId` against the trip owner, not the current user,
  otherwise a member gets a 404 when picking a category. `TripView` loads `/api/categories`
  (current user's): on a trip it must load the owner's, through
  `GET /api/categories?tripId=…` guarded by the access helper.
- Add Vitest and unit-test the helper (the repo has no test framework yet).
- Done when: an owner sees no change; a user added as member by hand in the DB can read, add
  and edit items with the owner's categories, but gets 404 on date change and trip deletion;
  a stranger gets 404 everywhere, including on `?tripId=` categories.

This is the riskiest step: one route left on the old filter either blocks members or leaks data.

### 2. Invite link

- Add `TripInvite` (migration).
- `POST /api/trips/[tripId]/invites` (owner only) returns a link to `/join/[token]`;
  `DELETE` revokes it.
- `app/join/[token]` page: logged out → signup (with a link to login), then back to the page;
  logged in → confirm and join. The page shows the trip name and the owner before asking
  for an account, so the invitee knows what they join.
- Return path after auth, missing today: `login` and `signup` actions always
  `redirect("/")` (`app/actions/auth.ts`). Add a `next` parameter, accepted only when it is a
  relative path starting with `/` and not `//` (no open redirect).
- `proxy.ts`: add `/join/` to the public paths, otherwise a logged-out invitee is sent to
  `/login` and the token is lost.
- `TripDetail`: "Share" button using the Web Share API (fits the PWA), member list,
  remove member (owner), leave trip (member).
- `GET /api/trips` also returns shared trips, with `isOwner` and `members`;
  `TripCard` shows a "shared" badge.
- Display a member by `User.name`, falling back to email (`name` is optional).
- Done when: a new user can sign up from a link and land in the shared trip, in at most
  three screens (invite page, signup, trip); an expired or revoked link shows a clear message.

### 3. Living collaboration

- Sync: React Query `refetchInterval` (~10 s) while a trip is open, plus refetch on window
  focus. No websockets (Vercel). Toggles are plain booleans, last write wins.
- `lib/notifications/trip-reminders.ts`: send the eve-of-departure reminder to members too
  (today it only targets the owner's push subscriptions).
- Push notification "X joined your list" to the owner.

### 4. Contacts

- "Already shared with" list, derived from co-membership: add someone to a trip directly,
  without a link, with a push notification. No friend request table.

## Open points

- Confirm the two decisions above (invitee account, link lifetime).
- Owner account deletion: deferred, the app has no account deletion yet. When it is added,
  decide between deleting shared trips (current cascade) and handing them to a member.
- "Who brings it": ruled out. Revisit only if first users of shared trips ask for it.

## Next action

Start step 1, through `/matters-spec-to-pr` or a short brief.
