# Contributing to WorkSpace

Thank you for contributing to **WorkSpace**! This repository enforces strict engineering standards so every change remains maintainable, tested, and documented.

## Git Branching Workflow
- `main` — Production-ready release branch.
- `develop` — Integration branch for verified phases.
- `feature/<scope>` — Branch off `develop` for new modules or phases.
- `bugfix/<scope>` — Branch off `develop` for defect fixes.

## Commit Convention
Follow [Conventional Commits](https://www.conventionalcommits.org/):
- `feat(auth): implement session cookie login`
- `fix(editor): cancel stale autosave requests`
- `docs(phase-0): add project foundation SPEC.md`
- `test(health): add Supertest integration checks`

## Pull Request Checklist
1. Create or reference a GitHub Issue.
2. Ensure `npm run typecheck`, `npm run lint`, `npm run test`, and `npm run build` pass.
3. Update `docs/specifications/phase-XX-.../SPEC.md`, `CHANGELOG.md`, `PROJECT_STATUS.md`, and `README.md`.
4. Verify no `.env` files or secrets are staged.
