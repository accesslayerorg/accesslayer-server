# Contract event fixtures

The indexer decodes contract events with hand-written code, so a renamed topic or
changed field in the contracts repository could break it without any test failing.
The fixture check closes that gap.

## What is checked

- `contracts-revision.txt` pins the commit of `accesslayerorg/accesslayer-contracts` the
  server is compatible with.
- `src/__fixtures__/contract-events.json` lists every event emitted at that revision:
  contract, name, number of topics and data fields.
- The `contract-event-fixtures` CI job checks out the pinned revision, rebuilds the
  list with `scripts/check-event-fixtures.cjs` and fails when an event was added,
  removed or changed (a topic or field change counts as changed).
- Every event name must appear in the server sources (a decoder) or be listed with a
  reason in `scripts/ignored-contract-events.json`. A new event with neither fails CI.
- `src/utils/contract-event-fixtures.test.ts` runs the same coverage rules in Jest.

The scan reads Rust sources as text; nothing from the contracts repository is built
or run.

## Ignored events

`scripts/ignored-contract-events.json` holds the events the server does not decode,
each with a reason. Remove an entry when you add its decoder.

## Updating the pinned revision

1. Check out the new contracts revision next to this repository.
2. Put its commit SHA in `contracts-revision.txt`.
3. Refresh the fixture:
   `node scripts/check-event-fixtures.cjs --contracts-dir ../accesslayer-contracts --write`
4. Review the diff of `src/__fixtures__/contract-events.json`: every changed event needs
   a decoder update or a deliberate ignore entry.
5. Run `node scripts/check-event-fixtures.cjs --contracts-dir ../accesslayer-contracts --check`.
