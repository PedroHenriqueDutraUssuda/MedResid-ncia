# Security Specification — MedResidência Firestore Rules

## 1. Data Invariants

1. **Strict Owner Isolation (Zero-Trust)**: Every study record (`questions`, `questionAttempts`, `flashcards`, `simulados`, `notes`, `studyTasks`) belongs exclusively to a single authenticated, email-verified user (`request.auth.uid == userId && incoming().ownerId == request.auth.uid`). Cross-user reads, lists, writes, or deletes are impossible.
2. **Master Gate**: No subcollection document under `/users/{userId}/...` can be created or updated unless the parent `/users/{userId}` profile document exists.
3. **Immutable Ownership & Timestamps**: `ownerId` and `createdAt` can never be mutated after creation. `createdAt` must equal `request.time` on creation, and `updatedAt` must equal `request.time` on updates.
4. **Terminal State Locking**: Completed mock exams (`/users/{userId}/simulados/{simuladoId}`) are created with `status == 'completed'` and cannot be updated after submission.
5. **Volumetric & Schema Integrity**: Every string and array enforces explicit `.size()` boundaries matching `firebase-blueprint.json` verbatim. Document IDs match `^[a-zA-Z0-9_-]+$` with length `<= 128`.
6. **Zero Shadow Fields**: All creates enforce `hasAll(...) && hasOnly(...)` and all updates use action-based `affectedKeys().hasOnly(...)` combined with `isValid[Entity](incoming())`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)

1. **Identity Spoofing on Question Create**: Authenticated user `userA` attempts to create `/users/userA/questions/q1` with `ownerId: "userB"`.
2. **Cross-Tenant Path Access**: Authenticated user `userA` attempts to read or write `/users/userB/questions/q1`.
3. **Unverified Email Write**: Authenticated user with `email_verified: false` attempts to create `/users/userA/notes/n1`.
4. **Shadow Field Injection ("Ghost Field")**: Valid `CustomQuestion` payload plus an extra undocumented key `isAdminApproved: true`.
5. **ID Poisoning**: Creating `/users/userA/questions/<200-char-invalid-$id>` with special characters or oversized document ID.
6. **Value Poisoning on Update**: Updating `notes/n1` with `content` exceeding 3000 characters or non-string type.
7. **Timestamp Forgery**: Creating `studyTasks/t1` with client-forged `createdAt` timestamp instead of `request.time`.
8. **Immutable Field Mutation**: Updating `questions/q1` attempting to modify `ownerId` or `createdAt`.
9. **Terminal State Violation**: Attempting to `update` a completed simulado `/users/userA/simulados/sim1` to alter `correctCount` or `accuracyPercent`.
10. **Array Overflow / Mismatch**: Creating `questions/q1` with 6 options or `optionComments.size() != options.size()`.
11. **Orphaned Subcollection Write (Master Gate Bypass)**: Creating `/users/userNew/questions/q1` before parent `/users/userNew` profile exists.
12. **Unscoped Query Scraping**: Listing `/users/userB/notes` or querying without `ownerId == request.auth.uid`.
