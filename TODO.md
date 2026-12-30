# TidyTrail TODO

## Setup

- [x] Choose the name
- [x] Create the project folder and Git repo
- [x] Add README and .gitignore
- [x] Make the first commit
- [x] Create the GitHub repo and push
- [x] Add `manifest.json` (Manifest V3) with only the permissions needed
- [x] Design the icon (16, 32, 48 and 128 px)
- [x] Build the popup layout
- [x] Build the settings page

## Version 1: core features

- [x] Clear all history
- [x] Clear a specific website
- [x] Clear the current site
- [x] Clear by time range (last 15 minutes, hour, 24 hours, 7 days, 1 month, custom)
- [x] Clear by keyword in the title or URL
- [x] Search and select individual entries
- [x] Keep list: sites that are never deleted
- [x] Preview and confirm before deleting
- [x] Export history to CSV or JSON before deleting
- [x] Saved cleaning profiles
- [x] New popup: separate tabs for custom choices and saved profiles
- [x] Two tabs, Settings and Profiles, with a sidebar that stays in place
- [x] Scheduled cleaning (hourly, daily, chosen days)
- [x] Run a missed schedule the next time Chrome opens
- [x] Warn when a schedule would miss visits
- [x] Keep only the newest scheduled backups
- [x] Clean when Chrome starts
- [x] Cleaning log (counts only, no site names)
- [x] Dark mode
- [x] Clear cached files, alone or with history, also on a schedule
- [x] Clear cookies and site data, protecting sites that share a sign-in with a kept site
- [x] Show a spinner while cleaning
- [x] Say why a backup was not saved
- [x] Clean very large histories without reaching Chrome's 64 MB message limit
- [x] Explain that a short time range can also clear older site data

## Version 1: code

- [x] Move to WXT, Tailwind CSS and TypeScript
- [x] Add ESLint, Prettier and import sorting
- [x] Use the same rules for the preview and for scheduled cleans
- [x] Split the popup and settings page scripts by part
- [x] One command for all checks, also run on GitHub for every push

## Version 1: testing

- [x] Keep list is respected by every cleaning option, including "clear all"
- [x] Preview count matches what is actually deleted
- [x] Clearing `example.com` does not touch `notexample.com`
- [x] Decide and test how subdomains are handled
- [x] Works with a very large history
- [x] Warn that synced devices may also lose the deleted history
- [x] Try every option in everyday Chrome, including "This site" from the toolbar
- [x] Test deletion, backups and schedules without a browser
- [x] Test the popup and settings page in a real browser
- [x] Two open settings tabs never drop a site from the keep list
- [ ] Try schedules in everyday Chrome, including "When Chrome opens"
- [ ] Try clicking a notification after a scheduled clean
- [ ] Try clearing cached files and cookies in everyday Chrome

## Version 1: launch

- [ ] Check the name on the Chrome Web Store and in a trademark database
- [x] Write the privacy policy and put it online
- [x] Prepare store screenshots, description and permission reasons
- [x] Make a home page
- [x] Build the zip to upload
- [ ] Set up a Chrome Web Store developer account
- [ ] Submit for review

## Version 2: automation and other data

- [ ] Always-delete list
- [ ] Auto-delete history older than a chosen number of days
- [ ] Clear the download list
- [ ] Clear saved form data

## Version 3: extras

- [ ] Keyboard shortcut
- [ ] Right-click menu: "Delete this site from history"
- [ ] Most visited sites with a delete button
- [ ] Multiple languages
- [ ] PIN lock for settings
