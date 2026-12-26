# Contributing to TabGarden

Thanks for helping. TabGarden is small on purpose, so please read the product principles first.

## Product principles

1. Organize browsing around tasks, not individual tabs.
2. Make saving and restoring effortless.
3. Never discard a user's saved context without permission.
4. Keep workspace management simple.
5. Keep browsing data local.
6. Do not turn into a complicated bookmark manager.

Things TabGarden will not do: close tabs automatically, open many tabs without approval, require an account, collect browsing history, or add paid features. Pull requests that go against these will be declined.

## Getting started

```
git clone https://github.com/ali-akbar-019/tabgarden
cd tabgarden
npm install
npm run dev
```

Run `npm run check` before you push. It type checks, runs the tests, and builds for Chrome, Firefox and the demo.

## Guidelines

- Keep browser APIs behind `BrowserAdapter`. UI and core code must not call `browser.*` directly.
- Core logic in `src/core` stays free of browser and React code, and takes the database as an argument.
- Every visible control must work. Do not add placeholder buttons.
- Anything destructive needs a confirmation that says what will be removed.
- Errors must be shown. Never report a save that did not happen.
- Write interface copy in a warm, plain tone. Do not use em dashes or en dashes, and avoid exaggerated claims.
- Keep the interface accessible: labels on inputs, visible focus, keyboard alternatives to drag and drop, and meaning that does not rely on color alone.
- Add or update tests for behavior you change.

## Pull requests

Describe what changed and why, and say which browsers you tried it in. Small, focused pull requests are easier to review.

By contributing you agree that your work is released under the MIT license.
