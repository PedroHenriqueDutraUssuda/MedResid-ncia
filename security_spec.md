# Security Specification — MedResidência Firestore Rules

## 1. Data Invariants

1. **Strict Owner Isolation (Zero-Trust)**: Every study record (`questions`, `questionAttempts`, `flashcards`, `simulados`, `notes`, `studyTasks`) belongs exclusively to a single authenticated, email-verified user (`request.auth.uid == userId && incoming().ownerId == request.auth.uid`). Cross-user reads, lists, writes, or deletes are impossible.
2. **Master Gate**: No subcollection document under `/users/{userId}/...` can be created or updated unless the parent `/users/{userId}` profile document exists.
3. **Immutable Ownership & Timestamps**: `ownerId` and `createdAt` can never be mutated after creation. `createdAt` must equal `request.time` on creation, and `updatedAt` must equal `request.time` on updates.
4. **Terminal State Locking**: Completed mock exams (`/users/{userId}/simulados/{simuladoId}`) are created with `status == 'completed'` and cannot be updated after submission.
5. **Volumetric & Schema Integrity**: Every string and array enforces explicit `.size()` boundaries matching `firebase-blueprint.json` verbatim. Document IDs match `^[a-zA-Z0-9_-]+$` with length `<= 128`.
6. **Zero Shadow Fields**: All creates enforce `hasAll(...) && hasOnly(...)` and all updates use action-based `affectedKeys().hasOnly(...)` combined with `isValid[Entity](incoming())`.
7. **Shared Global Question Bank (`/sharedQuestions/{questionId}`)**: Publicly readable (`resource.data.visibility == 'public'`, containing zero PII) so every user accessing the platform sees newly published questions. Creation requires an authenticated account with `ownerId == request.auth.uid`, `visibility == 'public'`, and a valid schema. Updates and deletions are strictly restricted to the original author (`existing().ownerId == request.auth.uid`) or verified admin (`dur.uss.ph95@gmail.com` with `email_verified == true`), with `ownerId`, `visibility`, and `createdAt` immutable.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)

1. **Identity Spoofing on Question Create**: Authenticated user `userA` attempts to create `/users/userA/questions/q1` or `/sharedQuestions/q1` with `ownerId: "userB"`.
2. **Cross-Tenant Path Access**: Authenticated user `userA` attempts to read or write `/users/userB/questions/q1` or update/delete `/sharedQuestions/q_of_userB`.
3. **Unauthenticated Write to Shared Bank**: Unauthenticated visitor attempts to create, update, or delete `/sharedQuestions/q1`.
4. **Shadow Field Injection ("Ghost Field")**: Valid `SharedQuestion` or `CustomQuestion` payload plus an extra undocumented key `isAdminApproved: true`.
5. **ID Poisoning**: Creating `/sharedQuestions/<200-char-invalid-$id>` with special characters or oversized document ID.
6. **Value Poisoning on Update**: Updating `/sharedQuestions/q1` or `notes/n1` with oversized text or non-string type.
7. **Timestamp Forgery**: Creating `studyTasks/t1` or `/sharedQuestions/q1` with client-forged `createdAt` timestamp instead of `request.time`.
8. **Immutable Field Mutation**: Updating `/sharedQuestions/q1` attempting to modify `ownerId`, `visibility`, or `createdAt`.
9. **Terminal State Violation**: Attempting to `update` a completed simulado `/users/userA/simulados/sim1` to alter `correctCount` or `accuracyPercent`.
10. **Array Overflow / Mismatch**: Creating `/sharedQuestions/q1` with 6 options or `optionComments.size() != options.size()`.
11. **Orphaned Subcollection Write (Master Gate Bypass)**: Creating `/users/userNew/questions/q1` before parent `/users/userNew` profile exists.
12. **Unscoped Query Scraping & Email Spoofing**: Listing `/users/userB/notes`, querying `/sharedQuestions` without `visibility == 'public'`, or attempting admin edit with `email_verified == false`.
