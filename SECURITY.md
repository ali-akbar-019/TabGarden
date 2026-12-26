# Security policy

## Reporting a vulnerability

Please report security problems privately. Open a GitHub security advisory on this repository (Security tab, "Report a vulnerability"), or contact the maintainer, Ali Akbar, through the email on his GitHub profile. Do not open a public issue for security reports.

Include the browser and version, the steps to reproduce, and what you expected to happen. You can expect an acknowledgment within a few days.

## Scope

The extension handles URLs and titles that come from the web and from imported files, so these areas matter most:

- Validation of imported JSON (`src/core/import-export.ts`). Unsupported or malformed addresses are dropped with a warning.
- URL handling. Only `http` and `https` addresses are saved and reopened. Browser internal pages and other schemes are reported and skipped.
- The message passed from the popup to the background worker (`src/background/messages.ts`) is validated before use.
- Permissions are kept to `tabs` and `storage`.

## Supported versions

Only the latest release receives fixes.
