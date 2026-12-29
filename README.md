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

Built with [WXT](https://wxt.dev), [Tailwind CSS](https://tailwindcss.com) and [Bun](https://bun.sh).

- `bun run dev`: opens a separate Chrome with the extension, and reloads it after each change
- `bun run build`: builds `dist/chrome-mv3`
- `bun run zip`: builds the file for the Chrome Web Store
- `bun run test`: runs the unit tests
- `bun run lint` and `bun run lint:fix`: check the code and the Tailwind classes
- `bun run format`: formats everything with Prettier

```
wxt.config.ts         Name, permissions and build settings
src/
  background.js       Starts cleans, from the popup or a schedule
  entrypoints/        The pages
    popup/            The toolbar popup: choose, preview, result
    options/          The Settings and Profiles pages
    offscreen/        Hidden page that creates the backup file
  theme.js            Sets light or dark before the page draws
  app.css             Tailwind setup, light and dark colors, shared component classes
  lib/                Logic used by more than one part
    match.js          Which visits match, and what the keep list protects
    history.js        Finding and deleting visits
    clean.js          Saves the backup, deletes visits, then clears cache and cookies
    extras.js         Clearing cached files and cookies, and when Chrome cannot
    schedule.js       When a schedule runs next
    scheduler.js      Runs due schedules, keeps the log and old backups in order
    profiles.js       Wording for saved profiles
    backup.js         CSV and JSON files
    settings.js       Saved settings
public/               Copied as is
  icons/              SVG source, and the PNG sizes Chrome requires
  fonts/              Bundled fonts and their licenses
tests/                Unit tests
```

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
