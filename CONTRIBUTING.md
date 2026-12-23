# Contributing

Thank you for helping. This page is the short version; [docs/DEVELOPER.md](docs/DEVELOPER.md) is the full one.

## Before you start

- Read [docs/DEVELOPER.md](docs/DEVELOPER.md). Look in [docs/ROADMAP.md](docs/ROADMAP.md) for ideas that are already described, and in [docs/DECISIONS.md](docs/DECISIONS.md) for the reason behind anything that looks strange.
- For a big change, open an issue first and say what you plan to do.

## Make a change

1. Make a branch.
2. Change the code. Keep to the rules in [docs/DEVELOPER.md](docs/DEVELOPER.md) section 6: plain JavaScript, nothing in the engine that touches the page, one short comment for every new exported name.
3. Add or change a test that shows the new behaviour. The tests state facts about the physics or the program, not stored output.
4. Change the documents that the change touches. The table in [docs/DEVELOPER.md](docs/DEVELOPER.md) section 9 says which.
5. Run the checks.

```
npm run build
npm test                 # about two minutes
npm run docs:api         # only when you changed a name that the code exports
npm run test:browser     # needs Playwright: npm install, then npx playwright install chromium
npm run docs:check
```

6. Open a pull request. Say what changed and why, in plain words. If the change moves a number that a test or [docs/PHYSICS.md](docs/PHYSICS.md) quotes, say so.

## Reports of a problem

Say which tab you were on, which light and scene, which browser and device, and what you expected. The **Hardware** tab can save a report of your device; add it to the issue.

## Licence

BeamShot is under the GNU Affero General Public License, version 3 ([NOTICE.md](NOTICE.md) explains why). By sending a change you agree that it is distributed under the same licence. Do not add code or data without a licence that allows this, and write down where it came from in `NOTICE.md`.
