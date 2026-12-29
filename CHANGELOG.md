# Changelog

All notable changes to `@romanbsd/mnemon-core`, `@romanbsd/mnemon-eve`, and
`@romanbsd/mnemon-openai`. Packages share one version.

## Unreleased

Ports the applicable fixes from upstream mnemon up to v1.0.1.

### Upgrading

This release moves the database to schema version 4.

- **The app role owns the tables:** nothing to do. The first call upgrades the
  schema automatically.
- **A separate owner role migrates:** run `initialize()` as the owner before
  deploying the new version. Until then, the app fails to start with an error
  that says so.
- The upgrade locks `insights` while it rebuilds the search tokens of non-ASCII
  memories. ASCII-only memories are left as they are.
- Update every client together. Version 0.4.0 and older cannot start against an
  upgraded schema, and there is no automatic downgrade.

### Changed

- **core:** an app role that lacks the rights to upgrade the schema gets a
  `MnemonConfigurationError` that says what to run, not "database operation
  failed". A schema newer than the client asks for a package update.
- **core:** `deduplicate` only skips a memory with the same wording, ignoring
  case, spacing, and sentence punctuation. Facts that use the same words
  differently ("Alice reports to Bob" and "Bob reports to Alice") used to be
  skipped and lost — after upstream `cfc20ced`.

### Added

- **core:** recall detects `WHY`, `WHEN`, and `ENTITY` questions in Hindi,
  Spanish, Arabic, French, Bengali, Portuguese, Indonesian, Russian, German, and
  traditional Chinese — ported from upstream (`ea3a325b`).

### Fixed

- **core:** words keep their combining marks and zero-width joiners, so Hindi,
  Bengali, and similar text no longer matches unrelated memories — ported from
  upstream (`fe842a1f`, `927e187d`).
- **core:** a negated restatement is suggested as `CONFLICT` instead of
  `DUPLICATE`, and a repeated "no longer …" is no longer a `CONFLICT` with
  itself — ported from upstream (`4c31eb89`, `0c4ec533`).

## 0.4.0 — 2026-12-13

### Added

- **eve:** opt in to turn-scoped `mnemon.memory` events with
  `streamToolOutcomes` to display proposal and forget statuses in Eve clients.

### Changed

- **eve, openai:** the optional Eve peer now requires `^1.11.0`.

### Fixed

- **eve:** personal slots use Eve's principal resolver so Eve suspends new recall
  and tool calls when another principal steers the turn. Existing user keys
  remain valid.

## 0.3.8 — 2026-11-16

### Added

- **openai:** new `@romanbsd/mnemon-openai` package — `createMnemonMemory` and
  `withMnemonMemory` for `@openai/agents`, reusing gates from
  `@romanbsd/mnemon-eve/gates`.
- **eve:** `@romanbsd/mnemon-eve/gates` subpath for framework-agnostic gates
  without requiring the `eve` peer. `eve` is an optional peer
  (`peerDependenciesMeta`); Jev APIs still need `eve` at runtime.

### Changed

- **eve:** `jevGate` / `jevRecallFilter` live in dedicated modules; `MNEMON_MEMORY_INSTRUCTIONS`
  moved to `instructions.ts`. Root package re-exports `./gates` plus Eve/Jev-only APIs.
- **openai:** `@openai/agents` peer is `^0.22.0` (tested window). Optional `eve`
  peer declared for the `/jev` subpath.

### Fixed

- **core:** entity extraction no longer treats numeric dotted tokens / abbreviations
  (`0.52`, `127.0.0.1`, `e.g`, `J.Y`) as paths, or ordinary all-caps emphasis words
  (`NEVER`, `ONLY`, `OK`, `FIXED`) as acronyms — ported from upstream mnemon
  (`2fe8a13c` / `#169`).
- **core:** wide-cast `knownEntities` admission now frequency-gates hot entities
  (`max(20, 1% of active insights)`), so common words stop snowballing across writes —
  ported from upstream mnemon (`d041c692` / `#160`).

## 0.3.7 — 2026-11-16

### Changed

- **eve:** the `eve` peer is `^1.0.0`. `decide` is unchanged. Memory recall still runs on `turn.started`.
- **core:** no behavior change. The version moves with `@romanbsd/mnemon-eve`.

## 0.3.6 — 2026-10-27

### Changed

- **eve:** the `eve` peer is `>=0.74.0 <0.85.0`. `decide` takes `signal`. Memory tools no longer send the current turn as recent context.
- **core:** no behavior change. The version moves with `@romanbsd/mnemon-eve`.

## 0.3.5 — 2026-10-26

### Changed

- **eve:** the `eve` peer is `>=0.74.0 <0.84.0`. `decide` is unchanged.
- **core:** no behavior change. The version moves with `@romanbsd/mnemon-eve`.

## 0.3.4 — 2026-10-22

### Changed

- **eve:** the `eve` peer is `>=0.74.0 <0.83.0`. `decide` is unchanged.
- **core:** no behavior change. The version moves with `@romanbsd/mnemon-eve`.

## 0.3.3 — 2026-10-21

### Changed

- **eve:** the `eve` peer is `>=0.74.0 <0.82.0`. `decide` is unchanged.
- **core:** no behavior change. The version moves with `@romanbsd/mnemon-eve`.

## 0.3.2 — 2026-10-16

### Changed

- **eve:** the `eve` peer is `>=0.74.0 <0.81.0`. `decide` is unchanged.
- **core:** no behavior change. The version moves with `@romanbsd/mnemon-eve`.

## 0.3.1 — 2026-10-11

### Changed

- **eve:** the `eve` peer is `>=0.74.0 <0.77.0`. `decide` is unchanged.
- **core:** no behavior change. The version moves with `@romanbsd/mnemon-eve`.

## 0.3.0 — 2026-10-08

### Breaking changes

- **eve:** requires `eve` `>=0.74.0 <0.75.0`. Eve 0.72 renamed `evaluate` to
  `decide` and `evaluationModel` to `decisionModel`. The Jev helpers call
  those names. `@ai-sdk/typesafe-ai` is `^3.0.16`.

### Changed

- **core:** no behavior change. The version moves with `@romanbsd/mnemon-eve`.

## 0.2.0 — 2026-09-28

### Breaking changes

- **core:** `enforceUserScope` now defaults to `true`. `initialize()` installs
  the `mnemon_user` RLS policy on existing schemas, and the policy is never
  dropped automatically. Rows written with a `userId` are visible only to that
  user, and callers without a `userId` see only tenant-wide rows. To keep the
  old behaviour, pass `enforceUserScope: false` on a schema that has never had
  the policy.
- **core:** the schema upgrades in place from v1 to v3 on `initialize()`:
  - `edges.derived` records where each edge came from.
  - There is a GIN index on `lower(entities)`.
  - The duplicate key now includes `user_id`, so users who share a namespace
    can each store the same fact.
- **core:** pgvector 0.8 or later is required when an embedding provider is
  configured. A missing extension is reported as not installed.
- **core:** `prune()` deletes at most `limit` rows of each kind per call
  (default 1000, max 10000). Call it again while any count equals `limit`.
- **core:** `effectiveImportance` is capped at 1, so it uses the same 0–1 scale
  as the retention threshold. The default threshold is now 0.25.
- **core:** `related()` throws on an out-of-range `maxDepth` or `limit`
  instead of clamping it.
- **core:** `"fts"` is removed from `RecallHit.matchedVia`. It was never
  returned.
- **eve:** `byTenantPrincipal` builds the user id the same way as Eve's
  `byPrincipal`: principal type, authenticator, issuer and id. Personal
  memories stored under 0.1.0's bare `principalId` can no longer be reached.
- **eve:** `recallLimit`, `recallCharBudget` and `relatedLimit` are validated.
  `recallLimit` and `relatedLimit` must be between 1 and 100.
- **eve:** requires `eve` `>=0.67.0 <0.68.0`.

### Added

- **core:** `prune()` permanently deletes old op-log entries, `once` records
  and forgotten memories.
- **core:** `withAuthorization(..., { embed })` embeds the listed texts before
  the transaction opens, so the transaction isn't held open during provider
  calls. `scope()` does this automatically.
- **core:** an HNSW index for providers of up to 2000 dimensions. Vector
  queries are cast so they use it.
- **eve:** an opt-in `forget_memory` tool (`forget: true` or
  `{ approval }`). It asks the user to approve every call by default. It
  emits `forget` events, and when enabled, recall shows each memory's id.
- **eve:** a `proposal` event with status `"error"` when the gate or the
  database throws.
- **eve:** the instructions tell the model to tell the user when a memory is
  saved.
- **eve:** `classification` is exported.

### Fixed

- **core:** concurrent migrations are serialized with an advisory lock and
  retried once after a duplicate-object error.
- **core:** stored embedding settings are checked before the HNSW index is
  built. An existing index with different dimensions is rejected.
- **core:** pgvector configuration errors are reported as
  `MnemonConfigurationError` rather than as database errors.
- **core:** generated edges no longer overwrite an explicit link's weight,
  metadata or `created_at`. Upserting a managed record replaces its derived
  edges and keeps explicit links.
- **core:** known entities are matched against the candidate's words instead
  of loading the whole entity dictionary.
- **core:** `related()` stops walking once it reaches the limit and caps each
  hop.
- **core:** `retentionCandidates` writes back only the scores that changed.
- **core:** reading embedding settings no longer takes a row lock. Confirmed
  settings are cached on the client.
- **core:** `termPattern([])` matches nothing.
- **eve:** the gate runs outside any database transaction, so a slow gate no
  longer holds a pooled connection.
- **eve:** replay records for recall and proposals include the Eve scope key,
  so users in a shared namespace never share one.
- **eve:** whitespace-only facts are rejected with reason `"empty"`.
- **eve:** recall labels count against `recallCharBudget`.

### Documentation

- `namespace` is documented as the application identifier. Users are kept
  apart by core's `enforceUserScope`, not by the namespace.
- Slot names must be 48 characters or fewer, because Eve tool names are
  limited to 64.
- `prune`'s `operationsBefore` must be older than Eve's session replay window.
- The costs of pre-embedding are documented.

## 0.1.0

First npmjs release.
