# Security Specification — E Block Maintenance

## 1. Data Invariants

1. **Strict Single-Owner Workspace Isolation (PII Protection)**:
   - Flat documents contain resident PII (owner names, owner mobile numbers, tenant names, tenant mobile numbers).
   - Every document across `societies`, `flats`, `payments`, `expenses`, and `reports` lives strictly under `/users/{userId}/societies/{societyId}` and stores `ownerId == userId`.
   - Only the authenticated, email-verified user whose `request.auth.uid == userId` may read, list, create, update, or delete any document under their path.
2. **Master Gate Relational Sync**:
   - Every subcollection (`flats`, `payments`, `expenses`, `reports`) MUST verify via `get()` that the parent `/users/{userId}/societies/{societyId}` document exists and its `ownerId == request.auth.uid` (except during atomic batch creation where `existsAfter()` validates the parent society created in the same batch).
3. **Immutable Ownership & Temporal Integrity**:
   - `ownerId` and `createdAt` are immutable after creation.
   - `createdAt == request.time` on create; `updatedAt == request.time` on create and update.
4. **Strict Key Allowlists & Size Caps**:
   - Every entity enforces `hasAll` and `hasOnly` on create, and explicit `affectedKeys().hasOnly(...)` action branches on update.
   - Every string enforces `.size()` bounds; `advMonths` array is bounded to `.size() <= 36` with element type checks.
   - Every document ID path variable enforces `isValidId()` on single-doc operations (`get`, `create`, `update`, `delete`).
5. **Query Enforcer**:
   - Every `allow list` explicitly checks `isOwner(userId)` AND `resource.data.ownerId == request.auth.uid`.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)

1. **Unauthenticated Read**: `GET /users/uidA/societies/e-block/flats/E-101` with `auth = null`.
2. **Cross-User PII Theft**: Authenticated `uidB` attempts `GET /users/uidA/societies/e-block/flats/E-101`.
3. **Unverified Email Write**: Authenticated `uidA` with `email_verified: false` attempts `CREATE /users/uidA/societies/e-block`.
4. **Identity Spoofing on Create**: `uidA` creates a flat under `/users/uidA/...` with `ownerId: "uidB"`.
5. **Shadow Ghost Field Injection**: `uidA` creates a society with extra field `{ "isAdmin": true }`.
6. **Immutable `ownerId` / `createdAt` Tampering**: `uidA` updates a flat attempting to change `ownerId` or `createdAt`.
7. **Client Timestamp Forgery**: `uidA` creates an expense with `createdAt` set to a past timestamp instead of `request.time`.
8. **ID Poisoning**: `uidA` creates a payment with document ID `"../../evil"` or a 200-char string.
9. **Resource Exhaustion / Oversized String**: `uidA` creates an expense with a 10,000-character `title`.
10. **Array Overflow / Type Poisoning**: `uidA` creates a payment with `advMonths` containing 40 elements or a non-string element `[123]`.
11. **Invalid Enum / Value Poisoning on Update**: `uidA` updates a flat setting `type: "Squatter"` or `name: 12345`.
12. **Orphaned Subcollection Write**: `uidA` creates a payment under `/users/uidA/societies/non-existent/payments/p1` without an existing parent society.
