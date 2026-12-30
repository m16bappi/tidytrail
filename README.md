# TidyTrail: Safe History Cleaner

A Chrome extension for clearing browsing history safely: preview what will be deleted, back it up, then clean.

## Features in version 1

- Clear all history
- Clear a specific website, or the current site
- Clear by time range
- Clear by keyword in the title or URL
- Search and select individual entries
- Keep list: sites that are never deleted
- Preview and confirm before deleting
- Export history before deleting
- Saved cleaning profiles
- Clear cached files, cookies and site data for one website or all of them
- Schedules: every hour, every day, chosen days, or when Chrome opens
- Missed schedules run the next time Chrome opens
- A log of recent runs, with counts only
- Light and dark themes

## Try it in Chrome

1. Run `bun install`, then `bun run build`.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Choose **Load unpacked** and select the `dist/chrome-mv3` folder.
4. Pin TidyTrail from the puzzle-piece menu.

Deleted history can't be restored, so try it in a separate Chrome profile first.

## Development

Built with [WXT](https://wxt.dev), [TypeScript](https://www.typescriptlang.org), [Tailwind CSS](https://tailwindcss.com) and [Bun](https://bun.sh).

- `bun run dev`: opens a separate Chrome with the extension, and reloads it after each change
- `bun run build`: builds `dist/chrome-mv3`
- `bun run zip`: builds the file for the Chrome Web Store
- `bun run check`: runs every check below and the build; GitHub runs it on each push
- `bun run test`: runs the tests, with an in-memory Chrome from `tests/chrome.ts`
- `bun run test:browser`: builds the extension and tests its pages in Chromium or Chrome for Testing; needs Bun 1.5
- `bun run typecheck`: checks the types, which the build does not do
- `bun run lint` and `bun run lint:fix`: check the code and the Tailwind classes
- `bun run format`: formats everything with Prettier

## Permissions

- `history`: find and delete visits
- `activeTab`: read the current tab's address for "This site"
- `downloads` and `offscreen`: save the backup file
- `storage`: remember settings on this device
- `browsingData`: clear cached files, cookies and site data
- `alarms`: run schedules on time
- `notifications`: tell you after a scheduled clean

## Privacy

All data stays on the user's device. TidyTrail makes no network requests.
