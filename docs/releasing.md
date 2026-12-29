# Releasing

1. `node scripts/version.ts 0.3.0`, and say what is new in `CHANGELOG.md` and `sdks/flutter/CHANGELOG.md`.
2. `pnpm check`, and merge into `main`.
3. Push the tag `v0.3.0`. GitHub makes the release, with the command as one file for each platform.
4. Publish the packages. **A version on pub.dev can't be taken back**, so do the dry run first:

   ```bash
   cd sdks/flutter && fvm flutter pub publish --dry-run && fvm flutter pub publish
   pnpm npm-package
   npm publish packages/cli/npm
   npm publish deploy/firebase/npm
   ```

5. Put the [public page](../apps/landing/README.md) there again: it names the version.
