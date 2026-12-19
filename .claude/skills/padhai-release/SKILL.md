---
name: padhai-release
description: Ship a new version of Padhai to GitHub Pages — tests, screenshots, What's new, service worker version, commit, tag, push, live check, and a WhatsApp message for friends. Run only when Harshit asks to release, publish, deploy or go live.
disable-model-invocation: true
---

# Release Padhai

1. **Clean start:** check `git status`. If there are unrelated changes, list them and ask what to include.
2. **Test:** run `npm test`. Stop and report if anything fails, because a red build never ships.
3. **Look:** check the screenshots in `tests/out/` for the screens this release touched, at 390 px and 1280 px, in Dusk Copper and Plum & Cream.
4. **Update the app's own notes:** add a short line to "What's new" for each change the student can see, and a Help manual section for each new feature.
5. **Offline cache:** bump the cache version in `sw.js` and make sure every new file is in its list, so phones get the update.
6. **Backend first:** if `supabase/schema.sql` changed since the last tag, stop and ask Harshit to run it in the Supabase SQL Editor. Wait for him to confirm.
7. **Commit and tag:** use the message `Release vX.Y: <main changes>` and tag `vX.Y`. Ask before pushing unless he already said to push.
8. **Verify live:** after about a minute, fetch https://harshit0742.github.io/Padhai/ and confirm the new version is served.
9. **Announce:** draft a three-line WhatsApp message for friends with what's new, why it helps, and the link.
