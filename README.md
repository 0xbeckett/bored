# bored

**Run of Show** is 0xbeckett's standalone dynamic workflow engine.

This initial scaffold deliberately contains only the HTTP boundary and shared contracts:

- `GET /health` returns `200 {"status":"ok"}`.
- `src/types.ts` is the implementation-free foundation for flow, worker, event, and alarm contracts.
- `docs/DESIGN.md` vendors the authoritative rev-2 design.

## Development

Requires Node 20+ and pnpm:

```sh
pnpm install
pnpm typecheck
pnpm test
pnpm start
```

No workflow interpreter, storage implementation, or scheduler exists yet.
