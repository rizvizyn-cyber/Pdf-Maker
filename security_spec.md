# Firestore Security Specification (Phase 0)

## Data Invariants
1. **Verified Ownership Gate**: Every read and write under `/workspaces/{ownerUid}/...` requires `request.auth != null`, `request.auth.token.email_verified == true`, and `request.auth.uid == ownerUid`.
2. **Master Gate Relational Sync**:
   - A `StaffProfile` (`/workspaces/{ownerUid}/staff/{staffId}`) cannot be created or modified unless `/workspaces/{ownerUid}` exists (`exists(...)`) and its `ownerUid == request.auth.uid`.
   - A `ClientPreset` (`/workspaces/{ownerUid}/staff/{staffId}/clients/{clientId}`) or `Quotation` (`/workspaces/{ownerUid}/staff/{staffId}/quotations/{quotationId}`) cannot be created or modified unless both the parent `/workspaces/{ownerUid}` and `/workspaces/{ownerUid}/staff/{staffId}` exist and match `ownerUid`.
   - A `QuotationItem` (`/workspaces/{ownerUid}/staff/{staffId}/quotations/{quotationId}/items/{itemId}`) cannot be created or modified unless the parent `Quotation` exists (`existsAfter` / `exists` for atomic batch creation).
3. **Immutable Ownership & Temporal Integrity**:
   - `ownerUid`, `staffId`, `quotationId`, and `createdAt` are immutable after creation.
   - `createdAt == request.time` on create; `updatedAt == request.time` on both create and update.
4. **Strict Payload & Size Constraints**:
   - All document IDs match `^[a-zA-Z0-9_\-]+$` with length `<= 128`.
   - Every string field has explicit `.size()` bounds; zero shadow/ghost fields allowed (`keys().hasOnly(...)` and `affectedKeys().hasOnly(...)`).
   - All numeric fields (`discount`, `deliveryCharges`, `vatPercent`, `subtotal`, `grandTotal`, `itemCount`, `quantity`, `rate`, `sortOrder`) are finite non-negative numbers.

## The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Write**: `request.auth == null` attempting to create `/workspaces/uid1`. Expected: `PERMISSION_DENIED`.
2. **Unverified Email Spoof**: `request.auth.uid == 'uid1'`, `request.auth.token.email_verified == false`. Expected: `PERMISSION_DENIED`.
3. **Cross-Tenant Read/List**: `uid2` listing `/workspaces/uid1/staff/s1/quotations`. Expected: `PERMISSION_DENIED`.
4. **Owner Spoofing on Create**: `uid2` writing `/workspaces/uid1/staff/s1` with `ownerUid: 'uid1'`. Expected: `PERMISSION_DENIED`.
5. **Path-ID Poisoning (Oversized ID)**: Creating `/workspaces/uid1/staff/${'a'.repeat(300)}`. Expected: `PERMISSION_DENIED`.
6. **Ghost / Shadow Field Injection**: Creating a `Quotation` with extra `isApproved: true` or `adminOverride: true` key. Expected: `PERMISSION_DENIED`.
7. **Orphaned Subcollection Write**: Creating `/workspaces/uid1/staff/missingStaff/quotations/q1` when `missingStaff` does not exist. Expected: `PERMISSION_DENIED`.
8. **Immutable Field Mutation**: Updating `createdAt` or `ownerUid` on an existing `Quotation`. Expected: `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: Setting `createdAt` or `updatedAt` to a client string or forged past timestamp instead of `request.time`. Expected: `PERMISSION_DENIED`.
10. **Negative Financial Poisoning**: Setting `deliveryCharges: -500` or `discount: -100` or `rate: -20`. Expected: `PERMISSION_DENIED`.
11. **Oversized String / DoW Attack**: Injecting a 500KB string into `quotationNo` or `clientName`. Expected: `PERMISSION_DENIED`.
12. **Base64 / Seller Map Shadow Key**: Injecting an unlisted key or oversized string inside the nested `seller` map. Expected: `PERMISSION_DENIED`.
