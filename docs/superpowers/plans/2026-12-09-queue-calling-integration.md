# ClinicEyes HIS Queue & Voice Calling Integration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Integrate the `hospital-queue` QR self-registration, digital ticket, waiting-room TV display, and Vietnamese voice-calling capabilities into ClinicEyes HIS for both the reception counter (`reception_tickets`) and doctor consultation rooms (`visits`), backed by PostgreSQL + NestJS SSE and styled in ClinicEyes HIS cyan tokens.

**Architecture:** A new `@Global()` NestJS `QueueModule` owns reception tickets (`ReceptionTicket` in PostgreSQL), room calling actions on existing `Visit` records (`calledAt`, `announceToken`), a Google Translate TTS proxy, and an RxJS-backed SSE stream (`QueueEventsService`). `ReceptionService`, `BillingService`, and `ConsultationService` trigger `queueEvents.notifyChange()` on visit lifecycle changes, while Next.js exposes public unauthenticated pages (`/dang-ky`, `/phieu/[id]`, `/qr`, `/tv`), thin unbuffered SSE & QR route handlers, and RBAC-protected staff controls (`/quay`, `/reception`, `/doctor`).

**Tech Stack:** NestJS 11, Prisma 6, PostgreSQL 16, RxJS 7, Jest + ts-jest, Next.js 15 (App Router), React 19, TailwindCSS 4, `qrcode`, `lucide-react`.

**Spec:** [2026-12-09-queue-calling-design.md](file:///D:/cliniceyes/HIS-CLINIC/docs/superpowers/specs/2026-12-09-queue-calling-design.md)

## Global Constraints

- Database remains **PostgreSQL 16** via Prisma ORM; migrations must be additive and idempotent (`IF NOT EXISTS` / `DO $$ ...`) with zero data loss to existing tables.
- All daily queue dates/resets MUST use `Asia/Ho_Chi_Minh` via `getLocalDateOnly()` (`backend/src/common/utils/date.util.ts`).
- Public endpoints (`@Public()`) MUST NEVER expose sensitive patient PII (`phone`, `cccd`, `address`, `dob`, clinical notes, diagnoses); room queues expose only `id`, `queueNumber`, `stt`, `patientName`, `status`, `calledAt`, `announceToken`.
- Staff mutation endpoints MUST enforce JWT + RBAC: reception actions require `RECEPTIONIST | ADMIN`; room calling actions require `DOCTOR | ADMIN`.
- Visual palette across all new public & staff views MUST match ClinicEyes HIS (`#0E7490`, `#0891B2`, `#164E63`, `#F3FAFC`, `#ECFEFF`, `#059669`; dark TV `#082F49` / `#0B141D`).
- TTS endpoint `GET /api/v1/queue/tts` MUST enforce `text.length <= 250` and an in-memory LRU cache capped at 200 entries.
- Voice announcement copy is fixed by spec:
  - Reception: `"Mời bệnh nhân có số thứ tự [digits] vào quầy tiếp nhận."`
  - Consultation room: `"Mời bệnh nhân số thứ tự [digits], [Họ tên bệnh nhân], vào [Tên phòng khám]."`

## Review Focus

1. **Concurrent reception registrations colliding on `(queueDate, sequenceNumber)`** — `QueueService.registerReceptionTicket` must retry Prisma `P2002` up to 5 times and allocate the next number instead of failing with 500 (tested in Task 2).
2. **Stale / previous-day ticket IDs or cookies** — `getReceptionTicket` returns 404, `findClientReceptionTicket` returns `null`, and `registerReceptionTicket` issues a fresh `001` for today instead of returning yesterday's ticket (tested in Task 2).
3. **Re-opening an already `IN_CONSULTATION` visit vs explicit "Gọi lại"** — `ConsultationService.startConsultation` must NOT increment `announceToken` when status is already `IN_CONSULTATION`, whereas `QueueService.callVisit` MUST increment `announceToken` (tested in Task 2 & Task 3).
4. **Unsafe `?origin=` on `/api/queue/qr` and invalid/oversized `?text=` on `/api/v1/queue/tts`** — non-`http(s):` origins (e.g. `javascript:`) must be rejected/ignored in QR generation, and empty or `>250` char TTS text must throw `BadRequestException` without outbound fetch (tested in Task 2 & Task 4).
5. **Simultaneous announcements from Reception + multiple Consultation Rooms on `/tv`** — FIFO `AnnouncementQueue` must play items strictly sequentially without overlapping audio, and recover via chime/speechSynthesis fallback on TTS failure without blocking later queued items (tested in Task 4).

---

## File Structure Overview

- **Database:**
  - Modify: `backend/prisma/schema.prisma`
  - Create: `backend/prisma/migrations/20261209000000_queue_calling_system/migration.sql`
- **Backend (`backend/src/modules/queue/`):**
  - Create: `queue.types.ts`, `dto/queue.dto.ts`, `queue-events.service.ts`, `queue.service.ts`, `queue.controller.ts`, `queue.module.ts`, `index.ts`
  - Create tests: `queue.service.spec.ts`, `queue.controller.spec.ts`
  - Modify: `backend/src/app.module.ts`, `backend/src/modules/reception/reception.service.ts`, `backend/src/modules/billing/billing.service.ts`, `backend/src/modules/consultation/consultation.service.ts`
- **Frontend Shared & Route Handlers:**
  - Modify: `frontend/package.json` (add `qrcode`, `@types/qrcode`)
  - Create: `frontend/src/types/queue.types.ts`, `frontend/src/lib/queue-client-ticket.ts`, `frontend/src/lib/queue-speech.ts`, `frontend/src/lib/queue-qr-origin.ts`, `frontend/src/lib/__tests__/queue-utils.test.ts`, `frontend/src/lib/use-public-queue.ts`
  - Create: `frontend/src/app/api/queue/stream/route.ts`, `frontend/src/app/api/queue/qr/route.ts`
- **Frontend Public Pages (no `AppShell`):**
  - Create: `frontend/src/app/dang-ky/page.tsx`, `frontend/src/app/phieu/[id]/page.tsx`, `frontend/src/app/qr/page.tsx`, `frontend/src/app/tv/page.tsx`
- **Frontend Staff HIS Integration:**
  - Create: `frontend/src/components/queue/ReceptionCallerBar.tsx`, `frontend/src/app/quay/page.tsx`
  - Modify: `frontend/src/app/reception/page.tsx`, `frontend/src/app/doctor/page.tsx`, `frontend/src/components/layout/AppShell.tsx`, `frontend/src/lib/i18n.ts`

---

### Task 1: Database Schema & Migration (`reception_tickets` + `visits` call columns)

**Files:**
- Modify: `backend/prisma/schema.prisma:50-165,333-376`
- Create: `backend/prisma/migrations/20261209000000_queue_calling_system/migration.sql`

**Interfaces:**
- Produces Prisma types & fields:
  - `ReceptionTicketStatus` enum: `WAITING | CALLING | DONE | SKIPPED`
  - `ReceptionTicket` model (`reception_tickets`): `id`, `queueDate`, `sequenceNumber`, `ticketNumber`, `status`, `deviceKey`, `calledAt`, `announceToken`, `calledById`, `createdAt`, `updatedAt`, unique `(queueDate, sequenceNumber)`
  - `Visit.calledAt: DateTime?` (`called_at`), `Visit.announceToken: Int @default(0)` (`announce_token`)

- [ ] **Step 1: Update `backend/prisma/schema.prisma`**

Add `ReceptionTicketStatus` enum, `ReceptionTicket` model with relation `calledBy User? @relation("ReceptionTicketCaller", fields: [calledById], references: [id], onDelete: SetNull)`, back-relation `calledTickets ReceptionTicket[] @relation("ReceptionTicketCaller")` on `User`, and two columns on `Visit`:
- `calledAt DateTime? @map("called_at") @db.Timestamptz(6)`
- `announceToken Int @default(0) @map("announce_token")`

Indexes on `ReceptionTicket`:
- `@@unique([queueDate, sequenceNumber])`
- `@@index([queueDate, status, sequenceNumber])`
- `@@index([queueDate, deviceKey])`
- `@@map("reception_tickets")`

- [ ] **Step 2: Create idempotent SQL migration `backend/prisma/migrations/20261209000000_queue_calling_system/migration.sql`**

Create enum `"ReceptionTicketStatus"` inside a `DO $$ BEGIN ... EXCEPTION WHEN duplicate_object THEN null; END $$;` block, `CREATE TABLE IF NOT EXISTS "reception_tickets" (...)` with FK to `"users"("id") ON DELETE SET NULL ON UPDATE CASCADE`, `CREATE UNIQUE INDEX IF NOT EXISTS` and `CREATE INDEX IF NOT EXISTS`, and `ALTER TABLE "visits" ADD COLUMN IF NOT EXISTS "called_at" TIMESTAMPTZ(6), ADD COLUMN IF NOT EXISTS "announce_token" INTEGER NOT NULL DEFAULT 0;`.

- [ ] **Step 3: Validate schema & regenerate Prisma Client**

Run in `D:\cliniceyes\HIS-CLINIC\backend`:
`npx prisma validate; npx prisma generate`
Expected: Schema valid and Prisma Client generated with `ReceptionTicketStatus` and `prisma.receptionTicket`.

- [ ] **Step 4: Apply migration if local PostgreSQL container is running**

Run in `D:\cliniceyes\HIS-CLINIC\backend`:
`npx prisma migrate deploy`
Expected: Migration `20261209000000_queue_calling_system` applied (if DB is currently stopped, note clearly and run when DB starts).

- [ ] **Step 5: Commit**

```powershell
git -C D:\cliniceyes\HIS-CLINIC add backend/prisma/schema.prisma backend/prisma/migrations/20261209000000_queue_calling_system/migration.sql
git -C D:\cliniceyes\HIS-CLINIC commit -m "feat(db): add reception_tickets table and visit call announcement columns"
```

---

### Task 2: Backend Queue Event Bus, DTOs, & Core `QueueService`

**Files:**
- Create: `backend/src/modules/queue/queue.types.ts`
- Create: `backend/src/modules/queue/dto/queue.dto.ts`
- Create: `backend/src/modules/queue/queue-events.service.ts`
- Create: `backend/src/modules/queue/queue.service.ts`
- Test: `backend/src/modules/queue/queue.service.spec.ts`

**Interfaces:**
- Consumes: `PrismaService`, `AuditLogService`, `getLocalDateOnly` from `../../common/utils/date.util`
- Produces:
  - `QueueEventsService`:
    - `notifyChange(): void`
    - `readonly changes$: Observable<void>` (debounced 100ms)
  - `QueueService`:
    - `getPublicSnapshot(): Promise<PublicQueueSnapshot>`
    - `registerReceptionTicket(input: { ticketId?: string | null; deviceKey?: string | null }): Promise<PublicReceptionTicket>`
    - `findClientReceptionTicket(input: { ticketId?: string | null; deviceKey?: string | null }): Promise<PublicReceptionTicket | null>`
    - `getReceptionTicketById(id: string): Promise<PublicReceptionTicket>`
    - `performReceptionAction(dto: ReceptionQueueActionDto, actorId: string, ipAddress?: string): Promise<{ ticket?: PublicReceptionTicket | null; ok?: boolean }>`
    - `callVisit(visitId: string, actorId: string, doctorId?: string | null): Promise<{ visit: PublicRoomVisit; room: PublicRoomQueue['room'] }>`
    - `callNextInRoom(roomId: string, actorId: string, doctorId?: string | null): Promise<{ visit: PublicRoomVisit; room: PublicRoomQueue['room'] } | null>`
    - `synthesizeVietnameseTts(text: string): Promise<Buffer>`

- [ ] **Step 1: Create `queue.types.ts`, `dto/queue.dto.ts`, and `queue-events.service.ts`**

- `queue.types.ts`: export `PublicReceptionTicket`, `PublicRoomVisit`, `PublicRoomQueue`, `PublicQueueSnapshot` matching Section 5.2 of the spec.
- `dto/queue.dto.ts`:
  - `RegisterReceptionTicketDto`: optional `ticketId?: string`, `deviceId?: string` (class-validator `@IsOptional() @IsString() @MaxLength(200)`).
  - `ReceptionQueueActionType = 'next' | 'call' | 'recall' | 'skip' | 'complete' | 'reset'`
  - `ReceptionQueueActionDto`: `@IsIn(['next', 'call', 'recall', 'skip', 'complete', 'reset']) action`, optional `@IsUUID() id?: string`.
- `queue-events.service.ts`: `@Injectable()` wrapping RxJS `Subject<void>`, exposing `notifyChange()` and `changes$ = this.subject.asObservable().pipe(debounceTime(100))`.

- [ ] **Step 2: Write failing unit tests in `backend/src/modules/queue/queue.service.spec.ts`**

Include tests covering every rule + Review Focus items #1, #2, #3, #4:
- `returns existing active WAITING/CALLING ticket when matching ticketId or deviceKey on today`
- `issues new ticket when previous ticket for same deviceKey is DONE or SKIPPED`
- `ignores stale ticketId from previous date and issues fresh 001 for today`
- `retries sequence allocation on Prisma P2002 unique constraint collision`
- `throws NotFoundException in getReceptionTicketById when ticket is from another day`
- `action next marks current CALLING as DONE and calls lowest WAITING with announceToken incremented`
- `action call recovers a SKIPPED ticket and demotes any other CALLING ticket back to WAITING`
- `action skip marks current CALLING as SKIPPED and auto-calls next WAITING`
- `action reset deletes today reception tickets and records AuditLog`
- `callVisit blocks WAITING_PAYMENT_EXAM with ForbiddenException and CANCELLED/COMPLETED with BadRequestException`
- `callVisit transitions WAITING_FOR_DOCTOR or WAITING_FOR_CLS to IN_CONSULTATION and increments announceToken`
- `callVisit on IN_CONSULTATION keeps status and increments announceToken (recall)`
- `callNextInRoom selects lowest queueNumber with status WAITING_FOR_DOCTOR only`
- `getPublicSnapshot returns clinic name, reception counts, rooms, and strips patient phone/cccd/address/clinicalNotes`
- `synthesizeVietnameseTts rejects empty text or >250 chars with BadRequestException and caches up to 200 entries`

- [ ] **Step 3: Run tests to verify they fail**

Run in `D:\cliniceyes\HIS-CLINIC\backend`:
`npx jest src/modules/queue/queue.service.spec.ts`
Expected: FAIL (`Cannot find module './queue.service'`).

- [ ] **Step 4: Implement `backend/src/modules/queue/queue.service.ts`**

Implement all methods in the Interfaces block:
- Format reception STT with `String(sequenceNumber).padStart(3, '0')` and room STT with `String(queueNumber).padStart(2, '0')`.
- In `registerReceptionTicket`: check active (`WAITING | CALLING`) ticket today by `ticketId` then `deviceKey`; otherwise allocate `(max(sequenceNumber) ?? 0) + 1` in a retry loop (up to 5 attempts on `P2002`). Always call `queueEvents.notifyChange()` after creating a ticket.
- In `performReceptionAction`: run state transitions inside `prisma.$transaction`, call `queueEvents.notifyChange()`, and record `AuditLog` on `reset`.
- In `callVisit` / `callNextInRoom`: enforce `WAITING_PAYMENT_EXAM` (`ForbiddenException`), `CANCELLED`/`COMPLETED` (`BadRequestException`), update `status: IN_CONSULTATION`, `startedAt: visit.startedAt ?? now`, `calledAt: now`, `announceToken: { increment: 1 }`, and call `queueEvents.notifyChange()`.
- In `getPublicSnapshot`: query `clinicConfig`, today's `receptionTicket`s, active `CONSULTATION` rooms, and today's non-completed/non-cancelled `Visit`s selecting ONLY safe fields (`id`, `queueNumber`, `roomId`, `status`, `calledAt`, `announceToken`, `patient: { select: { fullName: true } }`). Sort `calling` by `calledAt desc` (fallback `startedAt desc`).
- In `synthesizeVietnameseTts`: trim & validate `1 <= text.length <= 250`, serve from `Map<string, Buffer>` LRU (evict oldest when `size >= 200`), fetch `https://translate.google.com/translate_tts?ie=UTF-8&tl=vi&client=tw-ob&q=${encodeURIComponent(text)}` with desktop Chrome User-Agent and 8s timeout (`BadGatewayException` on upstream failure).

- [ ] **Step 5: Run tests to verify they pass**

Run in `D:\cliniceyes\HIS-CLINIC\backend`:
`npx jest src/modules/queue/queue.service.spec.ts`
Expected: All tests PASS.

- [ ] **Step 6: Commit**

```powershell
git -C D:\cliniceyes\HIS-CLINIC add backend/src/modules/queue
git -C D:\cliniceyes\HIS-CLINIC commit -m "feat(queue): add QueueService, DTOs, SSE event bus, and unit tests"
```

---

### Task 3: Backend `QueueController`, `QueueModule`, and Cross-Module Realtime Hooks

**Files:**
- Create: `backend/src/modules/queue/queue.controller.ts`
- Create: `backend/src/modules/queue/queue.module.ts`
- Create: `backend/src/modules/queue/index.ts`
- Modify: `backend/src/app.module.ts:15-48`
- Modify: `backend/src/modules/reception/reception.service.ts:20-25,365-372,535-542,578-583`
- Modify: `backend/src/modules/billing/billing.service.ts` (inject `QueueEventsService`, notify after paid transaction transitions exam visit)
- Modify: `backend/src/modules/consultation/consultation.service.ts:27-35,247-285` (and after `createClsOrders`, `completeVisit`, `submitClsResult`)
- Test: `backend/src/modules/queue/queue.controller.spec.ts`

**Interfaces:**
- Consumes: `QueueService`, `QueueEventsService`
- Produces:
  - Global `QueueModule` exporting `QueueEventsService` and `QueueService`
  - HTTP endpoints under `/api/v1/queue`:
    - `GET /public` (`@Public()`)
    - `GET /stream` (`@Public()`) — raw Express SSE (`Content-Type: text/event-stream; charset=utf-8`, `Cache-Control: no-cache, no-transform`, `X-Accel-Buffering: no`, immediate snapshot + `changes$` subscription + 15s `: ping\n\n` heartbeat + `req.on('close')` cleanup)
    - `POST /reception/register` (`@Public()`, sets `hq_ticket_id` & `hq_device_id` cookies with `Path=/; Max-Age=86400; SameSite=Lax`)
    - `GET /reception/my-ticket` (`@Public()`, reads `?id=&deviceId=` and `hq_ticket_id` / `hq_device_id` cookies, returns `{ ticket }`)
    - `GET /reception/ticket/:id` (`@Public()`, `ParseUUIDPipe`)
    - `POST /reception/action` (`@Roles(UserRole.RECEPTIONIST, UserRole.ADMIN)`)
    - `POST /rooms/visits/:id/call` (`@Roles(UserRole.DOCTOR, UserRole.ADMIN)`, `ParseUUIDPipe`)
    - `POST /rooms/:roomId/call-next` (`@Roles(UserRole.DOCTOR, UserRole.ADMIN)`, `ParseUUIDPipe`)
    - `GET /tts` (`@Public()`, streams `audio/mpeg` with `Cache-Control: public, max-age=86400`)

- [ ] **Step 1: Write failing tests in `backend/src/modules/queue/queue.controller.spec.ts`**

Test:
- RBAC/Public metadata via `Reflector`: verify `/public`, `/stream`, `/reception/register`, `/reception/my-ticket`, `/reception/ticket/:id`, `/tts` carry `IS_PUBLIC_KEY = true`; verify `/reception/action` requires `[RECEPTIONIST, ADMIN]`; verify `/rooms/visits/:id/call` and `/rooms/:roomId/call-next` require `[DOCTOR, ADMIN]`.
- `ConsultationService.startConsultation`:
  - When visit status is `WAITING_FOR_DOCTOR`, updates `calledAt` (Date) + `announceToken: { increment: 1 }` and invokes `queueEvents.notifyChange()`.
  - When visit status is already `IN_CONSULTATION`, does NOT increment `announceToken` and does NOT re-announce (Review Focus #3).

- [ ] **Step 2: Run test to verify it fails**

Run in `D:\cliniceyes\HIS-CLINIC\backend`:
`npx jest src/modules/queue/queue.controller.spec.ts`
Expected: FAIL (`Cannot find module './queue.controller'`).

- [ ] **Step 3: Implement `queue.controller.ts`, `queue.module.ts`, `index.ts`, and wire `AppModule` + hooks**

- `queue.controller.ts`: implement all 9 routes, parsing cookies safely via regex without adding extra dependencies, generating a UUID for `hq_device_id` when neither body/query `deviceId` nor `hq_device_id` cookie is present.
- `queue.module.ts`: mark `@Global()`, import `PrismaModule`, provide & export `QueueEventsService` and `QueueService`.
- `app.module.ts`: import `QueueModule`.
- `reception.service.ts`: inject `@Optional() private readonly queueEvents?: QueueEventsService`; call `this.queueEvents?.notifyChange()` after `createVisit`, `reassignRoom`, `cancelVisit`.
- `billing.service.ts`: inject `@Optional() private readonly queueEvents?: QueueEventsService`; call `this.queueEvents?.notifyChange()` after `createInvoice` / `confirmVietqrPayment` / `approveVoidInvoice` when the invoice touches a `visitId`.
- `consultation.service.ts`: inject `@Optional() private readonly queueEvents?: QueueEventsService`; in `startConsultation`, compute `const shouldAnnounce = visit.status === VisitStatus.WAITING_FOR_DOCTOR || visit.status === VisitStatus.WAITING_FOR_CLS;` and include `...(shouldAnnounce ? { calledAt: new Date(), announceToken: { increment: 1 } } : {})`, then call `this.queueEvents?.notifyChange()`; also call `this.queueEvents?.notifyChange()` after `createClsOrders`, `completeVisit`, and `submitClsResult`.

- [ ] **Step 4: Run all backend tests & build**

Run in `D:\cliniceyes\HIS-CLINIC\backend`:
`npm run test; npm run build`
Expected: All Jest specs PASS and `nest build` exits 0 with zero TypeScript errors.

- [ ] **Step 5: Commit**

```powershell
git -C D:\cliniceyes\HIS-CLINIC add backend/src
git -C D:\cliniceyes\HIS-CLINIC commit -m "feat(queue): expose queue REST/SSE endpoints and wire visit lifecycle hooks"
```

---

### Task 4: Frontend Queue Core Utilities, Dependencies, & Next.js Route Handlers

**Files:**
- Modify: `frontend/package.json` (install `qrcode`, `@types/qrcode`)
- Create: `frontend/src/types/queue.types.ts`
- Create: `frontend/src/lib/queue-client-ticket.ts`
- Create: `frontend/src/lib/queue-speech.ts`
- Create: `frontend/src/lib/queue-qr-origin.ts`
- Create: `frontend/src/lib/use-public-queue.ts`
- Create: `frontend/src/app/api/queue/stream/route.ts`
- Create: `frontend/src/app/api/queue/qr/route.ts`
- Test: `frontend/src/lib/__tests__/queue-utils.test.ts`

**Interfaces:**
- Consumes: Backend `/api/v1/queue/public`, `/api/v1/queue/stream`, `/api/v1/queue/tts`
- Produces:
  - `queue.types.ts`: `PublicQueueSnapshot`, `PublicReceptionTicket`, `PublicRoomQueue`, `PublicRoomVisit`, `ReceptionQueueAction`
  - `queue-client-ticket.ts`: `getOrCreateDeviceId(): string`, `saveClientTicket(ticket: PublicReceptionTicket): void`, `getSavedLocalTicket(): PublicReceptionTicket | null`, `resolveSavedTicketId(): Promise<string | null>`, `clearClientTicket(): void`
  - `queue-speech.ts`: `formatSttForSpeech(stt: string): string`, `buildReceptionAnnouncementText(stt: string): string`, `buildRoomAnnouncementText(stt: string, patientName: string, roomName: string): string`, `createAnnouncementQueue(player)` (FIFO sequential queue with fallback chime + `speechSynthesis`, returns `{ enqueue(text), clear(), setOnBlocked(cb) }`)
  - `queue-qr-origin.ts`: `resolveQrOrigin(opts: { queryOrigin?: string | null; envOrigin?: string | null; forwardedProto?: string | null; forwardedHost?: string | null; host?: string | null; fallbackOrigin: string }): string`
  - `use-public-queue.ts`: `usePublicQueue(initial?: PublicQueueSnapshot | null): { queue: PublicQueueSnapshot | null; connected: boolean; refresh: () => Promise<void> }`
  - Route handlers:
    - `GET /api/queue/stream` (unbuffered ReadableStream proxy to `${BACKEND_INTERNAL_URL}/api/v1/queue/stream`)
    - `GET /api/queue/qr` (PNG QR code for `${origin}/dang-ky` in `#0E7490` on `#FFFFFF`)

- [ ] **Step 1: Install `qrcode` and `@types/qrcode` in `frontend/`**

Run in `D:\cliniceyes\HIS-CLINIC\frontend`:
`npm install qrcode; npm install -D @types/qrcode`
Expected: `qrcode` added to `dependencies` and `@types/qrcode` added to `devDependencies`.

- [ ] **Step 2: Write failing Node test `frontend/src/lib/__tests__/queue-utils.test.ts`**

Test using Node 22's built-in `node:test` + native TypeScript execution (`node:assert/strict`) covering Review Focus #4 & #5:
- `formatSttForSpeech('001') === 'không không một'` and `formatSttForSpeech('01') === 'không một'`
- `buildReceptionAnnouncementText('001') === 'Mời bệnh nhân có số thứ tự không không một vào quầy tiếp nhận.'`
- `buildRoomAnnouncementText('01', 'Nguyễn Văn A', 'Phòng Khám Mắt 01') === 'Mời bệnh nhân số thứ tự không một, Nguyễn Văn A, vào Phòng Khám Mắt 01.'`
- `createAnnouncementQueue` plays 2 enqueued messages strictly in FIFO order without overlap (`order === ['start:1', 'end:1', 'start:2', 'end:2']`) and continues to #2 even when #1 rejects/falls back.
- `resolveQrOrigin` rejects `javascript:alert(1)` and non-http(s) schemes, accepts valid `https://clinic.example.com/extra` normalized to `https://clinic.example.com`, and falls back to `forwardedProto`/`forwardedHost`.

- [ ] **Step 3: Implement `queue.types.ts`, `queue-client-ticket.ts`, `queue-speech.ts`, `queue-qr-origin.ts`, `use-public-queue.ts`, and both Route Handlers**

- `queue-speech.ts`: include `playFallbackChime()` (Web Audio API gentle two-tone chime) and `speakViaBrowserFallback(text)` (`window.speechSynthesis` picking `vi-VN` voice if available) when `/api/v1/queue/tts` fails; detect `NotAllowedError` from `audio.play()` to trigger `onBlocked(true)` so `/tv` shows "Bật loa TV".
- `api/queue/stream/route.ts`: `export const runtime = 'nodejs'; export const dynamic = 'force-dynamic';` fetch `${backendInternalUrl}/api/v1/queue/stream` passing `signal: request.signal` and stream `upstream.body` with `Content-Type: text/event-stream; charset=utf-8`, `Cache-Control: no-cache, no-transform`, `X-Accel-Buffering: no`.
- `api/queue/qr/route.ts`: use `resolveQrOrigin` + `QRCode.toBuffer(\`${origin}/dang-ky\`, { width: 640, margin: 1, color: { dark: '#0E7490', light: '#ffffff' } })`, return `image/png` with `Cache-Control: no-store`.
- `use-public-queue.ts`: connect `EventSource('/api/queue/stream')` plus 3000ms fallback polling to `/api/v1/queue/public` so updates never stall even if SSE reconnects.

- [ ] **Step 4: Run unit tests & TypeScript check**

Run in `D:\cliniceyes\HIS-CLINIC\frontend`:
`node --test src/lib/__tests__/queue-utils.test.ts; npx tsc --noEmit`
Expected: All assertions PASS and `tsc --noEmit` exits 0.

- [ ] **Step 5: Commit**

```powershell
git -C D:\cliniceyes\HIS-CLINIC add frontend/package.json frontend/package-lock.json frontend/src/types/queue.types.ts frontend/src/lib frontend/src/app/api/queue
git -C D:\cliniceyes\HIS-CLINIC commit -m "feat(frontend): add queue utilities, FIFO TTS player, and SSE/QR route handlers"
```

---

### Task 5: Public Patient & Waiting-Room Pages (`/dang-ky`, `/phieu/[id]`, `/qr`, `/tv`)

**Files:**
- Create: `frontend/src/app/dang-ky/page.tsx`
- Create: `frontend/src/app/phieu/[id]/page.tsx`
- Create: `frontend/src/app/qr/page.tsx`
- Create: `frontend/src/app/tv/page.tsx`

**Interfaces:**
- Consumes: `usePublicQueue`, `queue-client-ticket`, `queue-speech`, `/api/v1/queue/public`, `/api/v1/queue/reception/*`, `/api/queue/qr`
- Produces: 4 standalone public routes (NOT wrapped in `AppShell`, never redirect to `/login`) styled in ClinicEyes HIS cyan palette (`#0E7490`, `#0891B2`, `#164E63`, `#F3FAFC`, `#ECFEFF`, dark TV `#082F49` / `#0B141D`).

- [ ] **Step 1: Implement `/dang-ky` (`frontend/src/app/dang-ky/page.tsx`)**

- Fetch clinic name from `/api/v1/queue/public` (fallback `"PHÒNG KHÁM CHUYÊN KHOA MẮT CLINICEYES"`).
- On mount, call `resolveSavedTicketId()` + `getOrCreateDeviceId()` → `GET /api/v1/queue/reception/my-ticket?id=...&deviceId=...`; if an active ticket exists (`WAITING` or `CALLING`), save locally and `router.replace('/phieu/' + ticket.id)`; if saved ticket no longer exists, call `clearClientTicket()`.
- Single prominent primary button **"Lấy số thứ tự"** (`bg-[#0E7490] hover:bg-[#155E75]`) calling `POST /api/v1/queue/reception/register` with `{ ticketId, deviceId }`, saving ticket locally and routing to `/phieu/${ticket.id}`.

- [ ] **Step 2: Implement `/phieu/[id]` (`frontend/src/app/phieu/[id]/page.tsx`)**

- Hydrate from local cache if `id` matches, fetch `GET /api/v1/queue/reception/ticket/${id}` (on 404: `clearClientTicket()` and `router.replace('/dang-ky')`), and live-sync status from `usePublicQueue()`.
- Display clinic name, dashed cyan card (`border-[#0891B2]`), giant STT (`text-7xl font-extrabold text-[#164E63] tabular-nums`), timestamp, live status banner (`CALLING` with animated cyan pulse: *"Đang gọi số của bạn. Vui lòng đến quầy tiếp nhận."*; `WAITING` with exact count ahead; `DONE` / `SKIPPED` with button *"Lấy số mới"* linking to `/dang-ky`).

- [ ] **Step 3: Implement `/qr` (`frontend/src/app/qr/page.tsx`)**

- Display clinic name & subtitle from `/api/v1/queue/public`, QR image `<img src="/api/queue/qr?origin=..." />`, full target URL `${origin}/dang-ky`, and **"In poster QR"** button (`window.print()`, `print:hidden`).
- Include a compact `print:hidden` control bar allowing staff to edit the QR base URL (default `process.env.NEXT_PUBLIC_QUEUE_BASE_URL || window.location.origin`) so opening `/qr` on `localhost:3001` can still print a LAN IP or tunnel QR cleanly.

- [ ] **Step 4: Implement `/tv` (`frontend/src/app/tv/page.tsx`)**

- Wrap query reader in `<Suspense>` (Next.js 15 requirement for `useSearchParams()`): read `mode` (`reception` | `rooms` | default combined) and `room` (`room.code` case-insensitive filter).
- Dark clinical TV palette (`bg-[#082F49]` / `bg-[#0B141D]`, calling highlight gradient `from-[#0E7490] to-[#0891B2]`, active badges `#10B981` / `#22D3EE`).
- Header: clinic name, live HH:mm:ss clock (`vi-VN`), realtime badge (`Trực tuyến` / `Đang kết nối...`), and **"Bật loa TV"** unlock button when `audioBlocked` is true (plus clicking anywhere unlocks audio).
- Track `announcedMapRef` (`Map<string, string>` keyed by `'reception'` and `'room:' + room.id`, storing `${id}:${announceToken}`). On the very first snapshot, seed `announcedMapRef` WITHOUT speaking. On subsequent snapshots, whenever a key's value changes (filtered by active `mode`/`room` scope!), enqueue the exact Vietnamese announcement text into `AnnouncementQueue` (FIFO).
- Render:
  - Combined mode: Left column **Quầy tiếp nhận** (giant calling STT + next 6 waiting numbers), Right column **Các phòng khám bác sĩ** (grid of consultation room cards showing room name, calling STT + patient full name with highlight flash on change, next 4 waiting patients, waiting & CLS counters).
  - Filtered modes (`?mode=reception`, `?mode=rooms`, `?room=PK-MAT-01`): expand selected section full-width for dedicated TVs.

- [ ] **Step 5: Verify TypeScript & Next.js build**

Run in `D:\cliniceyes\HIS-CLINIC\frontend`:
`npx tsc --noEmit; npm run build`
Expected: Exits 0; `/dang-ky`, `/phieu/[id]`, `/qr`, `/tv` compile cleanly without Suspense or SSR errors.

- [ ] **Step 6: Commit**

```powershell
git -C D:\cliniceyes\HIS-CLINIC add frontend/src/app/dang-ky frontend/src/app/phieu frontend/src/app/qr frontend/src/app/tv
git -C D:\cliniceyes\HIS-CLINIC commit -m "feat(frontend): add public queue registration, ticket, QR poster, and TV display pages"
```

---

### Task 6: Staff HIS Integrations (`/quay`, `/reception`, `/doctor`, `AppShell`, `i18n`)

**Files:**
- Create: `frontend/src/components/queue/ReceptionCallerBar.tsx`
- Create: `frontend/src/app/quay/page.tsx`
- Modify: `frontend/src/app/reception/page.tsx`
- Modify: `frontend/src/app/doctor/page.tsx`
- Modify: `frontend/src/components/layout/AppShell.tsx:33-107`
- Modify: `frontend/src/lib/i18n.ts`

**Interfaces:**
- Consumes: `apiClient`, `usePublicQueue`, `AppShell`, `/api/v1/queue/reception/action`, `/api/v1/queue/rooms/:roomId/call-next`, `/api/v1/queue/rooms/visits/:id/call`
- Produces:
  - `<ReceptionCallerBar />`: compact reception counter bar embedded at top of `/reception`
  - `/quay`: full reception calling station inside `AppShell` (`allowedRoles={['RECEPTIONIST', 'ADMIN']}`)
  - `/doctor` room selector + "Gọi số tiếp" + `/tv?room=<roomCode>` quick link + per-visit "Gọi loa / Gọi lại" button
  - Sidebar link `Quầy gọi số & TV` (`/quay`) for `RECEPTIONIST`, `ADMIN`

- [ ] **Step 1: Update `frontend/src/lib/i18n.ts` and `frontend/src/components/layout/AppShell.tsx`**

- Add `queueCounter` key to `nav` in both `vi` (`'Quầy gọi số & TV'`) and `en` (`'Queue & TV Display'`).
- Add nav item `{ href: '/quay', labelKey: 'queueCounter', group: 'clinical', roles: ['RECEPTIONIST', 'ADMIN'], icon: Tv }` (or `Megaphone`) in `AppShell.tsx` right under `/reception`.

- [ ] **Step 2: Create `ReceptionCallerBar.tsx` and `/quay` (`frontend/src/app/quay/page.tsx`)**

- `ReceptionCallerBar.tsx`: uses `usePublicQueue()`, displays current calling STT (`--` if none), waiting count badge, live TV sync dot, action buttons (**Gọi số tiếp**, **Gọi lại**, **Bỏ qua**, **Hoàn tất**) calling `apiClient.post('/queue/reception/action', ...)`, and quick-open links (`target="_blank"`) to `/tv`, `/qr`, and `/quay`.
- `/quay/page.tsx`: wrapped in `<AppShell title="Quầy gọi số & Màn hình TV" allowedRoles={['RECEPTIONIST', 'ADMIN']}>`. Displays large calling card (`bg-gradient-to-br from-[#0E7490] to-[#0891B2]`), 4 primary action buttons, waiting queue list with **"Gọi số này"** per ticket, recent list showing `SKIPPED` / `DONE` badges with **"Gọi lại"** button on `SKIPPED` tickets (`action: 'call'`), **"Reset ngày"** button with `window.confirm`, and quick links to `/tv`, `/tv?mode=reception`, `/qr`, `/dang-ky`.

- [ ] **Step 3: Embed `<ReceptionCallerBar />` in `frontend/src/app/reception/page.tsx`**

Render `<ReceptionCallerBar />` directly above the main Reception grid inside `<AppShell>` without altering existing keyboard shortcuts (`F2`, `F4`, `F8`) or intake/queue state.

- [ ] **Step 4: Add Room Selector & Voice-Calling Controls in `frontend/src/app/doctor/page.tsx`**

- Load active `CONSULTATION` rooms via `GET /catalogs/rooms?roomType=CONSULTATION&isActive=true`; initialize `selectedRoomId` to `user?.doctorProfile?.defaultRoomId` (if present in active rooms) or the first active consultation room.
- Pass `params: { roomId: selectedRoomId || undefined }` when calling `GET /consultation/queue`, and reload queue when `selectedRoomId` changes.
- In the left queue panel header, add:
  - Room `<select>` dropdown (compact, cyan clinical styling)
  - **"Gọi số tiếp"** button calling `POST /queue/rooms/${selectedRoomId}/call-next`, then opening the returned visit detail (`handleOpenVisit(res.visit.id, false)`) and refreshing the queue
  - Quick link **"Mở TV phòng"** (`target="_blank"` to `/tv?room=${selectedRoom.code}`)
- Update `F2` shortcut so when `selectedRoomId` is selected, it calls the next `WAITING_FOR_DOCTOR` patient in the active room (triggers voice call automatically via `startConsultation`).
- On each queue item (whose status is not `COMPLETED`/`CANCELLED`) and in the active patient chart header, add a **"Gọi loa"** / **"Gọi lại"** button (`Volume2` icon, `e.stopPropagation()`) calling `POST /queue/rooms/visits/${item.id}/call` and showing a confirmation toast (`notify('ok', ...)`).

- [ ] **Step 5: Run full verification across Backend & Frontend**

Run:
1. In `D:\cliniceyes\HIS-CLINIC\backend`: `npm run test; npm run build`
2. In `D:\cliniceyes\HIS-CLINIC\frontend`: `node --test src/lib/__tests__/queue-utils.test.ts; npx tsc --noEmit; npm run build`
Expected: All unit tests pass, zero TypeScript errors, both `nest build` and `next build` succeed cleanly.

- [ ] **Step 6: Commit**

```powershell
git -C D:\cliniceyes\HIS-CLINIC add frontend/src
git -C D:\cliniceyes\HIS-CLINIC commit -m "feat(frontend): integrate queue calling into reception, doctor, quay, and navigation"
```
