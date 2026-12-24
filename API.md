# Bag Pack API

All endpoints require an authenticated session (httpOnly `session` cookie set on login/signup), except `/api/cron/*` which authenticates with `CRON_SECRET`. Requests without a valid session get `401`; resources owned by another user return `404`.

**Shared trips.** A trip is accessible to its owner and to its members (users who joined through an invite link). Anyone else gets `404`, never `403`, so a trip's existence is not revealed. Members read the trip and add, edit, delete and check its items. Owner-only actions answer `404` to a member: changing the dates, deleting the trip, creating or revoking invite links, removing a member. Items on a trip use the trip owner's categories, for the owner and members alike. Templates, item templates and push subscriptions stay personal.

## Endpoints

### Trips

#### List trips
```
GET /api/trips
```

Trips the caller owns or is a member of, newest first, each with its items and participants:

```json
{
  "id": "string",
  "name": "string",
  "destination": "string | null",
  "startDate": "ISO 8601 | null",
  "endDate": "ISO 8601 | null",
  "items": [],
  "isOwner": "boolean (the caller owns the trip)",
  "owner": { "id": "string", "name": "string | null", "email": "string" },
  "members": [{ "id": "string", "name": "string | null", "email": "string" }]
}
```

Participants' emails are visible to the other participants (shown when `name` is empty).

#### Create a new trip
```
POST /api/trips
```

**Request body:**
```json
{
  "name": "string (required)",
  "destination": "string (optional)",
  "templateId": "string (optional, items of this trip template are copied; omitted = empty trip)",
  "startDate": "ISO 8601 date (optional)",
  "endDate": "ISO 8601 date (optional)"
}
```

**Response:** `201`, created trip in the list shape (`isOwner: true`, `members: []`)

#### Change a trip's dates (owner only)
```
PATCH /api/trips/[tripId]
```

**Request body:**
```json
{ "startDate": "YYYY-MM-DD | null", "endDate": "YYYY-MM-DD | null" }
```

**Response:** updated trip in the list shape; `400` on an invalid or reversed range; `404` to a member.

#### Delete a trip (owner only)
```
DELETE /api/trips/[tripId]
```

**Response:** `204`; `404` to a member.

---

### Sharing

#### Create an invite link (owner only)
```
POST /api/trips/[tripId]/invites
```

Each call creates a new link, valid 7 days and reusable by several people. Only the token's SHA-256 is stored.

**Response:** `201`
```json
{ "path": "/join/<token>", "expiresAt": "ISO 8601" }
```
`404` to a member or a stranger.

#### Disable every link of a trip (owner only)
```
DELETE /api/trips/[tripId]/invites
```

Revokes all active links of the trip at once. **Response:** `204`; `404` to a member.

#### Join a trip through a link
```
POST /api/invites/[token]
```

Joining twice, or as the owner, succeeds without adding a membership. A new member triggers a push to the owner's devices ("X joined your list").

**Response:** `200` `{ "tripId": "string" }`; `404` `{ "error": "Invite not found" }` for an expired, revoked or unknown link.

#### Remove a member (owner only)
```
DELETE /api/trips/[tripId]/members/[userId]
```

**Response:** `204`; `404` `{ "error": "Member not found" }` when the user is not a member; `404` to a member.

#### Leave a trip (member only)
```
DELETE /api/trips/[tripId]/membership
```

**Response:** `204`; `404` to the owner, who cannot leave their own trip.

---

### Categories

#### List categories
```
GET /api/categories
GET /api/categories?tripId=<tripId>
```

Without `tripId`, the caller's own categories. With `tripId`, the trip owner's categories (the ones a trip's items use), for the owner and members; `404` when the caller has no access to the trip.

**Response:** `[{ "id": "string", "name": "string", "color": "string | null" }]`, sorted by name.

#### Create a category
```
POST /api/categories
```

**Request body:** `{ "name": "string (required)", "color": "string (optional, default #3B82F6)" }`

**Response:** `201`, created category.

---

### Trip Templates

User-defined packing lists used to prefill a new trip. Items with `perDay: true` get
`quantity x trip duration in days` when copied into a trip (7 days when dates are omitted).

#### List templates
```
GET /api/templates
```

#### Create a template
```
POST /api/templates
```

#### Replace a template (name, emoji and the whole item list)
```
PUT /api/templates/[templateId]
```

**Request body (POST and PUT):**
```json
{
  "name": "string (required)",
  "emoji": "string (required, one of lib/templates/emojis.ts)",
  "items": [
    {
      "name": "string (required)",
      "categoryId": "string | null",
      "quantity": "integer >= 1 (required)",
      "perDay": "boolean (default: false)"
    }
  ]
}
```

#### Delete a template
```
DELETE /api/templates/[templateId]
```

Existing trips are not affected: their items were copied at creation.

---

### Item Templates

#### Create a new item template
```
POST /api/items
```

**Request body:**
```json
{
  "categoryId": "string (required)",
  "name": "string (required)",
  "quantity": "number (optional, default: 1)",
  "notes": "string (optional)"
}
```

**Response:** Created item template object

---

### Packing List Items

#### Add an item to a trip
```
POST /api/trips/[tripId]/items
```

**Request body:**
```json
{
  "name": "string (required)",
  "categoryId": "string (optional, one of the trip owner's categories, else 404)",
  "quantity": "number (optional, default: 1)",
  "notes": "string (optional)"
}
```

**Response:** `201`, created packing list item object

#### Edit an item
```
PATCH /api/trips/[tripId]/items/[itemId]
```

**Request body** (every field optional, at least one):
```json
{
  "name": "non-empty string",
  "categoryId": "string (one of the trip owner's categories) | null (moves it to Other)",
  "quantity": "integer >= 1"
}
```

**Response:** updated item; `400` on an invalid field; `404` when the item or category is not found.

#### Delete an item
```
DELETE /api/trips/[tripId]/items/[itemId]
```

**Response:** `204`

#### Mark an item as packed
```
PATCH /api/trips/[tripId]/items/[itemId]/packed
```

**Request body:**
```json
{
  "packed": "boolean (required)"
}
```

**Response:** Updated item object

#### Mark an item as brought back
```
PATCH /api/trips/[tripId]/items/[itemId]/brought-back
```

**Request body:**
```json
{
  "broughtBack": "boolean (required)"
}
```

**Response:** Updated item object

---

### Notifications

#### Register this device for push notifications
```
POST /api/push-subscriptions
```

**Request body:** the browser's `PushSubscription.toJSON()`
```json
{
  "endpoint": "https URL (required)",
  "keys": { "p256dh": "string (required)", "auth": "string (required)" }
}
```

Upserts on `endpoint`: a device re-registered under another account moves to that account.

**Response:** `204`

#### Unregister this device
```
DELETE /api/push-subscriptions
```

**Request body:**
```json
{ "endpoint": "string (required)" }
```

**Response:** `204`

#### Send eve-of-departure reminders (cron)
```
GET /api/cron/trip-reminders
Authorization: Bearer $CRON_SECRET
```

Called daily by a Vercel Schedule (`vercel.json` → `schedules.trip-reminders`, 18:00 Europe/Paris all year round). Notifies every device of every participant (owner and members, once per device) of each trip starting tomorrow (Europe/Paris calendar day). A trip records the start date it was reminded for (`reminderSentFor`), so re-running is harmless and moving the trip re-arms the reminder; the trip is marked once one push succeeded, participants whose push failed are not retried. Subscriptions the push service reports as gone (404/410) are deleted.

**Response:**
```json
{ "trips": 1, "sent": 2, "expired": 0, "failed": 0 }
```

---

## Setup

1. Set up your database connection in `.env.local`:
   ```
   DATABASE_URL="postgresql://user:password@localhost:5432/bagpack_dev"
   ```

   Trip reminders also need Web Push keys and a cron secret (set the same variables on Vercel):
   ```
   NEXT_PUBLIC_VAPID_PUBLIC_KEY="..."  # npx web-push generate-vapid-keys
   VAPID_PRIVATE_KEY="..."
   VAPID_SUBJECT="mailto:you@example.com"  # contact sent to push services
   CRON_SECRET="..."                       # openssl rand -hex 32
   ```

2. Run migrations:
   ```bash
   npm run prisma:migrate
   ```

3. Start the development server:
   ```bash
   npm run dev
   ```

4. (Optional) Open Prisma Studio to view/edit data:
   ```bash
   npm run prisma:studio
   ```
