# Docs screenshots

Playwright scripts that take the screenshots in `src/assets` from a running
Fileglancer. Use them whenever a docs change needs a new picture or the app's
look has moved on from an old one. Each script takes the light and the dark
version of its images.

Nothing here runs on its own, and nothing overwrites `src/assets` until you
say so.

## One-time setup

```bash
npm install
npx playwright install chromium
```

## Take the screenshots

1. Find the `*.spec.ts` file in this folder that takes the pictures you need.
   If there isn't one, [add a screenshot](#add-a-screenshot).
2. Start a Fileglancer instance and set it up as the comment at the top of
   that script says. Some pictures need particular data or settings in the
   instance.
3. Run:

   ```bash
   npm run screenshots
   ```

   To run one script, or one test: `npm run screenshots -- name.spec.ts`,
   `npm run screenshots -- -g "test name"`. To watch the browser, add
   `--headed`.

Settings for every script, both optional:

| Variable | Default | Meaning |
| --- | --- | --- |
| `FG_URL` | `http://127.0.0.1:7878` | The instance to photograph. |
| `FG_PASSWORD` | none | Password for the single-user login form. Okta logins aren't supported. |

A script can read more variables of its own. It lists them in the comment at
the top of the file.

## Review, then apply

The pictures land in `screenshots/out/`, which Git ignores, laid out like
`src/assets`. Look through them. To copy all of them over the docs images:

```bash
npm run screenshots:apply
git diff --stat
```

To apply only some, copy those files by hand.

Commit the new images together with the script change that made them.

## Add a screenshot

Add a test to a `*.spec.ts` file in this folder, or start a new file for a
new area of the docs. Name the file after the docs page or feature it
covers. `helpers.ts` has what you need:

- `openApp(page)` opens Fileglancer and signs in.
- `shoot(page, 'base-images/name-{theme}.png')` takes both themes. The name
  is the image's path under `src/assets`. Pass `{ height }` to crop to the
  top of the page.
- `band(page, 300)` adds a blank band above the app for labels. Call it before
  `annotate`.
- `annotate(page, notes)` draws red boxes, arrows, and labels. Marks are placed
  from each target's position on the page, so they follow layout changes.

A minimal test:

```ts
import { expect, test } from '@playwright/test';

import { annotate, openApp, shoot } from './helpers';

test('home folder link', async ({ page }) => {
  await openApp(page);
  const home = page.getByRole('link', { name: 'Go to home folder' });
  await expect(home).toBeVisible();
  await annotate(page, [{ target: home, box: true }]);
  await shoot(page, 'task-images/home-folder-{theme}.png');
});
```

Keep the pictures the same from one instance to the next:

- Find elements by role and accessible name, not by position or CSS class.
- Wait for the element the picture is about before you call `shoot`.
- Use `page.route` to replace API responses that differ between instances,
  such as a list of the user's own items.
- Read anything a person might need to change, such as the name of an item to
  feature, from an `FG_` environment variable with a default.

At the top of each script, write a comment that says what the instance needs
before the script runs, and which variables the script reads.
