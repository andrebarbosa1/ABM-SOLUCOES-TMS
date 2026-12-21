# Brudam TMS — Security Specification (Phase 0)

## 1. Data Invariants
1. Every document in every tenant collection belongs strictly to a single authenticated user (`ownerId == request.auth.uid`).
2. `workspaces/{workspaceId}` can only be read, created, or updated when `workspaceId == request.auth.uid`.
3. `minutas/{minutaId}/eventos/{eventoId}` inherits ownership from its parent `/minutas/{minutaId}` via `get()` (or `getAfter()` on atomic batch creation) AND requires `ownerId == request.auth.uid`.
4. `ocorrencias/{ocorrenciaId}` can only be created when the referenced `minutaId` exists and belongs to `request.auth.uid`.
5. All writes require verified Google authentication (`request.auth != null && request.auth.token.email_verified == true`).
6. All `createdAt` (on create) and `updatedAt` (on create/update) fields must equal `request.time`.
7. `ownerId` and `createdAt` are immutable on update.
8. Terminal states are locked against further updates:
   - `minutas`: `entregue` or `cancelada`
   - `coletas`: `coletada` or `cancelada`
   - `manifestos`: `encerrado` or `cancelado`
   - `ocorrencias`: `resolvida`
   - `financeiro`: `pago` or `cancelado`
   - `cotacoes`: `convertida` or `perdida`
9. All `list` queries enforce `resource.data.ownerId == request.auth.uid`.
10. Every string enforces a `.size()` ceiling matching `firebase-blueprint.json`, and every ID path variable enforces `isValidId(id)`.
11. `manifestos.minutaIds` is strictly bounded to `.size() <= 50` and verifies element 0 is a string when non-empty.

## 2. Dirty Dozen Attack Payloads (Must Return PERMISSION_DENIED)
1. **Cross-tenant Create**: User A creates `/minutas/min-1` with `{ ownerId: "user-B", ... }`.
2. **Shadow Field Injection**: User A creates `/clients/cli-1` adding `{ isAdmin: true }` not in allowed keys.
3. **Spoofed Timestamp**: User A creates `/coletas/col-1` with `{ createdAt: "2020-01-01T00:00:00Z" }` instead of server `request.time`.
4. **Oversized ID Poisoning**: User A writes to `/vehicles/` + `"a".repeat(200)`.
5. **Unverified Email Write**: User with `email_verified: false` attempts to create a `financeiro` entry.
6. **Terminal State Mutation**: User A updates a `minuta` whose existing `status` is `"entregue"` back to `"em_transito"`.
7. **Owner Reassignment**: User A updates `/clients/cli-1` changing `ownerId` from `"user-A"` to `"user-B"`.
8. **Type Poisoning on Update**: User A updates `/minutas/min-1` with `{ valorFrete: "hacked" }` (string instead of number).
9. **Orphaned Occurrence**: User A creates `/ocorrencias/oc-1` referencing `minutaId: "nonexistent-minuta"`.
10. **Cross-tenant List Scrape**: User A queries `/clients` without matching `ownerId == "user-A"`.
11. **Unbounded Array Bomb**: User A creates `/manifestos/mdf-1` with 120 items in `minutaIds`.
12. **Subcollection Parent Bypass**: User A creates `/minutas/minuta-of-B/eventos/ev-1` with `{ ownerId: "user-A" }`.
