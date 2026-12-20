# Collaborative trip lists: implementation plan

Status: planned, not started (2026-11-23)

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
  `trip: { userId }` / `{ id, userId }` filters copied across ~8 routes.
- Add Vitest and unit-test the helper (the repo has no test framework yet).
- Done when: an owner sees no change; a user added as member by hand in the DB can read and
  edit items but gets 404 on date change and trip deletion; a stranger gets 404 everywhere.

This is the riskiest step: one route left on the old filter either blocks members or leaks data.

### 2. Invite link

- Add `TripInvite` (migration).
- `POST /api/trips/[tripId]/invites` (owner only) returns a link to `/join/[token]`;
  `DELETE` revokes it.
- `app/join/[token]` page: logged out → login/signup, then back to the page; logged in →
  confirm and join.
- `TripDetail`: "Share" button using the Web Share API (fits the PWA), member list,
  remove member (owner), leave trip (member).
- `GET /api/trips` also returns shared trips, with `isOwner` and `members`;
  `TripCard` shows a "shared" badge.
- Display a member by `User.name`, falling back to email (`name` is optional).
- Done when: a new user can sign up from a link and land in the shared trip.

### 3. Living collaboration

- Sync: React Query `refetchInterval` (~10 s) while a trip is open, plus refetch on window
  focus. No websockets (Vercel). Toggles are plain booleans, last write wins.
- `AddItemForm` on a shared trip uses the owner's categories.
- `lib/notifications/trip-reminders.ts`: send the eve-of-departure reminder to members too
  (today it only targets the owner's push subscriptions).
- Push notification "X joined your list" to the owner.

### 4. Contacts

- "Already shared with" list, derived from co-membership: add someone to a trip directly,
  without a link, with a push notification. No friend request table.

## Open points

- Invite link lifetime (proposal: 7 days, reusable until expiry or revocation).
- What happens to a shared trip when its owner deletes their account (today: cascade delete).

## Next action

Start step 1, through `/matters-spec-to-pr` or a short brief.
