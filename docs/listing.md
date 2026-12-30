# Chrome Web Store listing

Copy each part into the matching field of the developer dashboard.

## Store listing

- **Category:** Privacy & Security
- **Language:** English
- **Images:** the files in `docs/images`. The store icon is `public/icons/128.png`.

### Description

```
Clear your browsing history without losing what matters. TidyTrail shows you exactly what will be deleted before anything goes.

CHOOSE WHAT TO CLEAR
• Everything, the site you are on, chosen websites, or pages with a word in the title or address
• The last 15 minutes up to all time, or your own dates
• History, cached files, and cookies with other site data

SEE IT FIRST
• A preview lists every visit that matches
• Untick anything you want to keep
• Save a CSV or JSON backup before deleting

PROTECT YOUR SITES
• Add sites to your keep list, and TidyTrail never deletes their visits
• Cookies are protected too when a site shares its sign-in with one on your list

LET IT RUN BY ITSELF
• Save your choices as a profile
• Run it every hour, every day, on chosen days, or when Chrome opens
• Missed runs happen the next time you open Chrome

PRIVATE BY DESIGN
• No account, no ads, no analytics
• TidyTrail makes no network requests. Everything stays on your device.

GOOD TO KNOW
• Chrome can't undo a deletion. A backup is a record of your visits; it can't be loaded back into Chrome.
• If Chrome sync is on, deleted visits may also disappear from your other devices.
• Scheduled cleans delete without asking first.
• Clearing cookies can sign you out of websites.
```

## Privacy practices

### Single purpose

```
TidyTrail lets people preview, back up and clear their browsing data (history, cached files, and cookies with other site data), by hand or on a schedule.
```

### Permission justifications

**history**

```
Finds the visits that match the user's choices, lists them in the preview, and deletes the ones the user confirms or schedules.
```

**storage**

```
Saves the user's settings, keep list, profiles, schedules and a log of past scheduled cleans on the device.
```

**activeTab**

```
Reads the address of the current tab when the user opens the popup, so they can choose "This site". Page content is never read.
```

**downloads**

```
Saves the CSV or JSON backup before anything is deleted, shows that file when asked, and removes the extension's own older scheduled backups.
```

**offscreen**

```
Creates the backup file. A service worker cannot create a file URL, so a hidden page does it and closes straight after.
```

**alarms**

```
Starts scheduled cleans at the time the user chose.
```

**notifications**

```
Tells the user the result of a scheduled clean, if they turned this on for that schedule.
```

**browsingData**

```
Clears cached files, cookies and other site data for the websites and time the user chose. The extension never reads this data.
```

### Remote code

No, the extension does not use remote code.

### Data usage

Google asks for this even though the data never leaves the device.

- Tick **Web history**: TidyTrail reads addresses, titles and visit times.
- Leave the other types unticked.
- Tick all three statements: data is not sold, not used for anything unrelated, and not used for credit or lending.

### Privacy policy

`docs/privacy.html`, which is online at:

```
https://m16bappi.github.io/tidytrail/privacy.html
```
