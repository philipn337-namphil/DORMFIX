# ERD v1.0 - frozen logical schema

이 문서는 2026-09-10 specification의 authoritative column inventory이며 15개 entity와 user_roles를 포함한다. SQL storage name은 engineering mapping(snake_case, User는 app_user)이다. 누락된 nullability/default, notification type, history enum 완전성을 임의로 만들지 않는다. Phase 0에는 business DDL을 제공하지 않고 각 slice가 검토된 Flyway migration을 추가한다. ENUM은 logical enum을 뜻하며 string column과 CHECK constraint는 ADR-007의 physical convention 제안이다.

## User

```text
id BIGINT PK
email VARCHAR(255) UNIQUE NOT NULL
password_hash VARCHAR(255) NOT NULL
name VARCHAR(50) NOT NULL
phone VARCHAR(20) NULL
student_number VARCHAR(30) NULL UNIQUE
status ENUM NOT NULL
last_login_at TIMESTAMPTZ NULL
created_at TIMESTAMPTZ NOT NULL
updated_at TIMESTAMPTZ NOT NULL
```

## Dormitory

```text
id BIGINT PK
name VARCHAR(100)
address VARCHAR(255)
timezone VARCHAR(50)
active BOOLEAN
created_at TIMESTAMPTZ
updated_at TIMESTAMPTZ
```

## Building

```text
id BIGINT PK
dormitory_id BIGINT FK -> Dormitory
code VARCHAR(30)
name VARCHAR(100)
active BOOLEAN
created_at TIMESTAMPTZ
updated_at TIMESTAMPTZ
```

## Space

```text
id BIGINT PK
building_id BIGINT FK -> Building
code VARCHAR(50)
name VARCHAR(100)
type ENUM
floor INTEGER
description VARCHAR(500) NULL
active BOOLEAN
created_at TIMESTAMPTZ
updated_at TIMESTAMPTZ
```

## Residence

```text
id BIGINT PK
resident_id BIGINT FK -> User
room_space_id BIGINT FK -> Space
start_date DATE
end_date DATE NULL
created_at TIMESTAMPTZ
```

## Facility

```text
id BIGINT PK
space_id BIGINT FK -> Space
name VARCHAR(100)
facility_type VARCHAR(50)
asset_code VARCHAR(100) NULL UNIQUE when present
status ENUM
installed_at DATE NULL
description VARCHAR(500) NULL
created_at TIMESTAMPTZ
updated_at TIMESTAMPTZ
```

## MaintenanceCategory

```text
id BIGINT PK
parent_id BIGINT FK -> MaintenanceCategory NULL
code VARCHAR(50) UNIQUE
name VARCHAR(100)
default_priority ENUM
active BOOLEAN
sort_order INTEGER
created_at TIMESTAMPTZ
updated_at TIMESTAMPTZ
```

## MaintenanceRequest

```text
id BIGINT PK
request_number VARCHAR(30) UNIQUE
reporter_id BIGINT FK -> User
space_id BIGINT FK -> Space
facility_id BIGINT FK -> Facility NULL
category_id BIGINT FK -> MaintenanceCategory
title VARCHAR(150)
description TEXT
priority ENUM
status ENUM
entry_policy ENUM
contact_before_entry BOOLEAN
preferred_visit_start TIMESTAMPTZ NULL
preferred_visit_end TIMESTAMPTZ NULL
duplicate_of_id BIGINT FK -> MaintenanceRequest NULL
status_reason VARCHAR(500) NULL
resolved_at TIMESTAMPTZ NULL
closed_at TIMESTAMPTZ NULL
version BIGINT
created_at TIMESTAMPTZ
updated_at TIMESTAMPTZ
```

## MaintenanceAssignment

```text
id BIGINT PK
request_id BIGINT FK -> MaintenanceRequest
worker_id BIGINT FK -> User
assigned_by_id BIGINT FK -> User
assigned_at TIMESTAMPTZ
unassigned_at TIMESTAMPTZ NULL
unassigned_by_id BIGINT FK -> User NULL
reason VARCHAR(500) NULL
```

## MaintenanceVisit

```text
id BIGINT PK
request_id BIGINT FK -> MaintenanceRequest
worker_id BIGINT FK -> User
created_by_id BIGINT FK -> User
scheduled_start TIMESTAMPTZ
scheduled_end TIMESTAMPTZ
actual_started_at TIMESTAMPTZ NULL
actual_ended_at TIMESTAMPTZ NULL
status ENUM
entry_policy_snapshot ENUM
contact_before_entry BOOLEAN
note VARCHAR(500) NULL
created_at TIMESTAMPTZ
updated_at TIMESTAMPTZ
```

## Attachment

```text
id BIGINT PK
request_id BIGINT FK -> MaintenanceRequest
uploader_id BIGINT FK -> User
type ENUM
object_key VARCHAR(500) UNIQUE
original_filename VARCHAR(255)
content_type VARCHAR(100)
file_size BIGINT
created_at TIMESTAMPTZ
```

## Comment

```text
id BIGINT PK
request_id BIGINT FK -> MaintenanceRequest
author_id BIGINT FK -> User
content TEXT
visibility ENUM
created_at TIMESTAMPTZ
deleted_at TIMESTAMPTZ NULL
```

## WorkLog

```text
id BIGINT PK
request_id BIGINT FK -> MaintenanceRequest
visit_id BIGINT FK -> MaintenanceVisit NULL
worker_id BIGINT FK -> User
action_type ENUM
description TEXT
created_at TIMESTAMPTZ
```

## RequestHistory

```text
id BIGINT PK
request_id BIGINT FK -> MaintenanceRequest
actor_id BIGINT FK -> User NULL
event_type ENUM
previous_status ENUM NULL
new_status ENUM NULL
metadata JSONB NULL
created_at TIMESTAMPTZ
```

## Notification

```text
id BIGINT PK
recipient_id BIGINT FK -> User
request_id BIGINT FK -> MaintenanceRequest NULL
type ENUM
title VARCHAR(150)
message VARCHAR(500)
read_at TIMESTAMPTZ NULL
created_at TIMESTAMPTZ
```

## Supporting user_roles

User는 RESIDENT, WORKER, ADMIN, SUPER_ADMIN 여러 role을 가질 수 있다. Supporting table/collection 이름은 user_roles이며 Frozen specification은 정확한 column을 정하지 않았다. user_id FK와 role의 composite primary key는 proposed physical mapping이므로 authentication migration에서 승인한다.

## Enum inventory

| Enum / field | Frozen values |
|---|---|
| UserStatus | ACTIVE, SUSPENDED, WITHDRAWN |
| Role | RESIDENT, WORKER, ADMIN, SUPER_ADMIN |
| SpaceType | ROOM, CORRIDOR, LOUNGE, LAUNDRY_ROOM, RESTROOM, LOBBY, KITCHEN, STUDY_ROOM, OTHER |
| FacilityStatus | ACTIVE, OUT_OF_SERVICE, RETIRED |
| Priority | LOW, NORMAL, HIGH, EMERGENCY |
| Request status | REPORTED, ASSIGNED, IN_PROGRESS, ON_HOLD, RESOLVED, CLOSED, REJECTED, DUPLICATE |
| Entry policy and visit snapshot | RESIDENT_PRESENT_REQUIRED, ABSENT_ENTRY_ALLOWED |
| Visit status | SCHEDULED, COMPLETED, CANCELED, NO_ACCESS |
| AttachmentType | REPORT, BEFORE_REPAIR, AFTER_REPAIR, OTHER |
| CommentVisibility | PUBLIC, STAFF_ONLY |
| WorkActionType | INSPECTION, REPAIR, REPLACEMENT, TEST, NOTE |
| History previous/new status | Request status, nullable |
| RequestHistory event_type | Examples below; complete set not specified |
| Notification type | REQUEST_SUBMITTED, ASSIGNED_TO_YOU, UNASSIGNED_FROM_YOU, REQUEST_ASSIGNED, REQUEST_STARTED, REQUEST_HELD, REQUEST_RESUMED, REQUEST_RESOLVED, REQUEST_CLOSED, REQUEST_REOPENED, REQUEST_REJECTED, REQUEST_MARKED_DUPLICATE, VISIT_SCHEDULED, VISIT_RESCHEDULED, VISIT_CANCELED, VISIT_COMPLETED, VISIT_NO_ACCESS, COMMENT_ADDED (ADR-029) |

RequestHistory examples: REQUEST_CREATED, STATUS_CHANGED, PRIORITY_CHANGED, CATEGORY_CHANGED, ASSIGNED, UNASSIGNED, VISIT_SCHEDULED, VISIT_RESCHEDULED, VISIT_COMPLETED, MARKED_DUPLICATE, REOPENED, CLOSED. actor_id may be null for system actions. These examples are not a complete enum declaration.

## Frozen constraints and indexes

- Building UNIQUE(dormitory_id, code); Space UNIQUE(building_id, code).
- User email and student_number unique; nullable unique values use PostgreSQL normal null semantics. Category code, request_number and attachment object_key unique. Facility asset_code unique when present.
- Residence room_space must be an active ROOM below an active hierarchy at creation/end; preserve historical records. Its interval is `[start_date, end_date)`, where `end_date` is the first non-resident date. Creation produces only a current row (`end_date` NULL); historical closure is the explicit end command. No resident periods overlap; PostgreSQL daterange exclusion is the concurrency safeguard. Same ROOM concurrent residents are allowed because V1 has no capacity contract.
- Categories may be hierarchical. Do not replace them with a hard-coded category enum.
- MaintenanceRequest is the central aggregate with JPA @Version optimistic locking. On RESIDENT creation, `reporter_id` is the JWT subject; `space_id` is that resident's current Residence ROOM; the Space hierarchy and category are active; and an optional Facility belongs to that Space and is not RETIRED (`OUT_OF_SERVICE` remains reportable). The server initializes status to REPORTED, priority from the category default, and duplicate_of_id to NULL. After ID allocation, `request_number` is the stable `DF-<id>` public identifier. The same creation transaction appends one RequestHistory row with event_type REQUEST_CREATED, actor_id=reporter_id, and new_status=REPORTED. Index access patterns: (status, created_at), (space_id, status), (reporter_id, created_at), (category_id, created_at), (priority, status).
- MaintenanceAssignment has at most one active assignment per request, defined as unassigned_at IS NULL. Planned physical constraint: CREATE UNIQUE INDEX ux_assignment_active_request ON maintenance_assignment(request_id) WHERE unassigned_at IS NULL.
- V7 physical rules for MaintenanceAssignment: `assigned_at` is NOT NULL DEFAULT CURRENT_TIMESTAMP; `unassigned_at`, `unassigned_by_id` and `reason` are nullable; `reason` is VARCHAR(500); the request and all three user foreign keys use ON DELETE RESTRICT; `ux_assignment_active_request` is created as the partial unique index above; and an index on (worker_id, assigned_at DESC) serves the worker assignment listing. A row is never hard deleted; ending an assignment sets `unassigned_at` and `unassigned_by_id`. The assignment table is the single source of truth and MaintenanceRequest carries no denormalized assignee column, so a read projecting `assigneeId` resolves the row whose `unassigned_at` is null. V7 also replaces ck_request_history_event_type so it admits REQUEST_CREATED, REQUEST_ASSIGNED and REQUEST_REASSIGNED; V6 is not edited. Index access pattern: (request_id) partial unique on active rows, (worker_id, assigned_at DESC).
- Duplicate requests reference the original request. V1 permits no chain: `duplicate_of_id` must point at a request that is not itself DUPLICATE, and a self-reference is rejected, so cycles are impossible without a graph walk. The value is written once by mark-duplicate because DUPLICATE is terminal.
- V8 lifecycle rules: `status_reason` is a projection of the current status, written by every transition and cleared to NULL when the command supplies none; the append-only RequestHistory keeps each transition's reason. `resolve` writes `resolved_at`, `close` writes `closed_at`, and `reopen` clears `resolved_at` while leaving `closed_at` untouched. `close`, `reject` and `mark-duplicate` end the active MaintenanceAssignment in the same transaction; `resolve` does not, and `reopen` requires an active assignment. V8 replaces ck_request_history_event_type so it admits REQUEST_CREATED, REQUEST_ASSIGNED, REQUEST_REASSIGNED, REQUEST_STARTED, REQUEST_HELD, REQUEST_RESUMED, REQUEST_RESOLVED, REQUEST_CLOSED, REQUEST_REOPENED, REQUEST_REJECTED and REQUEST_MARKED_DUPLICATE; V6 and V7 are not edited.
- Visit consent snapshot is immutable after creation. Visits are distinct from request resolution.
- V9 physical rules for MaintenanceVisit: `worker_id` is the request's current active assignee resolved by the server and `created_by_id` is the acting user; `scheduled_start` and `scheduled_end` are NOT NULL with CHECK `scheduled_start < scheduled_end`; `actual_started_at` and `actual_ended_at` are nullable, are written only by complete, and carry CHECK ordering plus a CHECK that they are present only when status is COMPLETED; `status` and `entry_policy_snapshot` are string enums with CHECK constraints; `note` is VARCHAR(500) nullable; the request and all three user foreign keys use ON DELETE RESTRICT. A request has at most one open visit, enforced by `CREATE UNIQUE INDEX ux_visit_open_request ON maintenance_visit(request_id) WHERE status = 'SCHEDULED'`, and `(request_id, scheduled_start DESC)` serves the per-request listing. Rows are never hard deleted; cancel and no-access are status changes. V9 also replaces ck_request_history_event_type to admit VISIT_SCHEDULED, VISIT_RESCHEDULED, VISIT_COMPLETED, VISIT_CANCELED and VISIT_NO_ACCESS alongside the existing eleven; V6, V7 and V8 are not edited. Index access pattern: (request_id) partial unique on open rows, (request_id, scheduled_start DESC).
- Actual attachment binaries live in S3; DB holds metadata and object keys only.
- V13 physical rules for Attachment: `type` is a string enum with a CHECK constraint over the frozen AttachmentType values; `object_key` is VARCHAR(500) NOT NULL UNIQUE and is generated by the server as `requests/{requestId}/attachments/{uploaderId}/{uuid}`, never containing the file name; `original_filename` is VARCHAR(255) NOT NULL; `content_type` is VARCHAR(100) NOT NULL and `file_size` is BIGINT NOT NULL with CHECK `file_size > 0`, both recorded from what the store reports rather than from the client; `created_at` is NOT NULL DEFAULT CURRENT_TIMESTAMP; the request and uploader foreign keys use ON DELETE RESTRICT. Rows are never updated or hard deleted and V1 has no delete path. Registering an attachment writes no RequestHistory row, so V13 leaves ck_request_history_event_type unchanged. Orphan policy: an uploaded but unregistered object is eligible for deletion 24 hours after creation by a storage-side lifecycle job; the application never deletes objects. Per ADR-034 uploads carry the signed object tag `upload-state=pending`, registration retags the object `registered` before the row is inserted, and a bucket lifecycle rule expires pending objects one day after creation; no column or migration is involved. Index access pattern: (request_id, created_at), unique (object_key).
- V10 physical rules for WorkLog: `action_type` is a string enum with a CHECK constraint over the frozen WorkActionType values; `description` is NOT NULL TEXT; `created_at` is NOT NULL DEFAULT CURRENT_TIMESTAMP; the request and worker foreign keys and the nullable `visit_id` all use ON DELETE RESTRICT. A supplied `visit_id` must belong to the same request, which the application enforces because the constraint spans two rows. `(request_id, created_at)` serves the per-request listing. Rows are append-only in code as well: every column is mapped updatable = false, there is no mutator, and no update or delete path exists. Appending a work log writes no RequestHistory row and does not modify the request, so V10 leaves ck_request_history_event_type unchanged. Index access pattern: (request_id, created_at).
- V11 metadata PATCH rules for MaintenanceRequest: `space_id`, `reporter_id`, `request_number` and `duplicate_of_id` are never changed by PATCH; a resident may change `title`, `description`, `entry_policy`, `contact_before_entry` and the preferred visit timestamps while the request is REPORTED, and an administrator may change `category_id`, `priority` and `facility_id` while it is REPORTED, ASSIGNED, IN_PROGRESS or ON_HOLD. Changing `category_id` does not reset `priority`. A patch that changes nothing leaves `version` and `updated_at` untouched. V11 replaces ck_request_history_event_type to admit CATEGORY_CHANGED, PRIORITY_CHANGED and REQUEST_METADATA_UPDATED alongside the existing sixteen; their `metadata` carries changed field names only, never values. V6 through V10 are not edited.
- V12 physical rules for Comment: `visibility` is a string enum with a CHECK constraint over PUBLIC and STAFF_ONLY; `content` is NOT NULL TEXT; `created_at` is NOT NULL DEFAULT CURRENT_TIMESTAMP; `deleted_at` is nullable and is the only column written after insert; the request and author foreign keys use ON DELETE RESTRICT. Rows are never hard deleted and there is no update path. The ERD has no column for who deleted a comment, so deletion appends a COMMENT_DELETED RequestHistory row instead of widening the table; V12 replaces ck_request_history_event_type to admit it. `(request_id, created_at)` serves the per-request listing. Index access pattern: (request_id, created_at).
- RequestHistory metadata for the eight lifecycle events carries `reason` when the command supplied a `statusReason` (ADR-028); rows written before that rule carry none and are not backfilled. No migration is needed because neither a column nor an event type changes. The read path projects metadata into typed response fields and never returns the raw JSON.
- V14 physical rules for Notification (ADR-029): `type` is VARCHAR(50) NOT NULL with a CHECK over the frozen NotificationType values; `title` is VARCHAR(150) NOT NULL and `message` VARCHAR(500) NOT NULL, both fixed server templates without user-entered text; `read_at` is nullable and is the only column written after insert; `created_at` is NOT NULL DEFAULT CURRENT_TIMESTAMP; `recipient_id` references app_user and the nullable `request_id` references maintenance_request, both ON DELETE RESTRICT. V1 has no delete path and no retention period. Index access pattern: (recipient_id, created_at DESC, id DESC) for the listing, and a partial index on (recipient_id) WHERE read_at IS NULL for the unread count and read-all.
- WorkLog and RequestHistory are append-only in normal operation. Comment soft deletion uses deleted_at. See the frozen [retention policy](permission-state-matrix-v1.md).

이 foundation은 추가 business entity, lifecycle state, role association을 도입하지 않는다. Foreign-key delete action, 미정 nullability, user_roles mapping, 추가 check는 owning slice에서 결정하고 [review note](../architecture/open-questions.md)에 기록한다.
