# Modular boundaries

Global Clinic OS starts as a modular monolith. Every domain keeps the same internal layers:

- `presentation`: UI adapters for the module.
- `api`: route handlers, server actions, request contracts.
- `application`: use cases and orchestration.
- `domain`: business invariants independent from frameworks.
- `infrastructure`: persistence and external adapters.

Phase 0 implements only foundation modules:

- `identity`
- `tenancy`
- `users`
- `audit`

The following folders are reserved contracts for future phases and intentionally contain no clinical logic yet:

- `patients`
- `scheduling`
- `clinical`
- `odontogram`
- `treatments`
- `billing`
- `files`
- `notifications`
- `integrations`
- `ai`
