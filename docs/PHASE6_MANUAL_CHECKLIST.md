# Phase 6: what to check by hand

The automated tests (`npm test`, `npm run smoke`, `npm run restore-e2e`) cover the logic, the
screens' behaviour and a real restore. They cannot click Windows' own file dialogs or judge how
something looks. Do this once on your PC; it takes about 15 minutes. Tick as you go.

## Setup
- [ ] `npm run dev`. Make 4 pages: one with a picture and a sticky note, one with a bullet list and
      a link, one you will delete, one plain. Put two in a folder, add a tag, pin one.

## Autosave and Trash (6a, 6b)
- [ ] Type, then stop: "SAVED" appears by itself within ~2 s. Close the window right after typing:
      the page is there on reopening.
- [ ] Delete a page: it is in **Trash**. Restore it: it is back with its folder and tag.
- [ ] Delete another and use "Delete forever": MUSE asks first. It is gone from Recovery too.

## Organizing and search (6c, 6d)
- [ ] Create a folder, a subfolder; move a page in; delete the folder: its pages move up one level.
- [ ] Archive a page: it leaves the list; the "Archived" filter shows it.
- [ ] **Ctrl+F**: search a word from page text, a sticky note, a tag and a folder name.
      The match is highlighted. Searching for a word from a page in the Trash finds nothing.

## Recovery (6e)
- [ ] Edit a page, wait 10+ minutes (or use a page you have edited over time), edit again.
      **Recovery** lists the page with several copies, newest first.
- [ ] "Put this copy back" asks first; afterwards the page has the old text and a new
      "Kept before a copy was put back" copy exists. Put that one back: you are where you started.

## Backups (6e): the real file dialogs
- [ ] **Backups → Back up to a file…** The Windows save dialog opens with a name like
      `muse-backup-2026-12-23.musebackup`. Save it to your Desktop. The message shows page and picture counts.
- [ ] Open the file's properties: a few KB to a few MB, not 0 bytes. (It is a ZIP: renaming it to `.zip`
      lets you look inside.)
- [ ] **Change folder…** opens the folder picker. Choose one; the path updates. "Use MUSE's folder" goes back.
- [ ] Switch automatic backups Off, then On: no error.

## Restore (6e): this one closes the app
- [ ] After making the Desktop backup, delete a page and add a page called "After backup".
- [ ] **Restore from a file…** → choose the Desktop file. The dialog shows its date and counts.
      Choose **Keep what I have**: nothing changes.
- [ ] Again, choose **Replace everything**. MUSE says it is closing, then closes.
- [ ] Start MUSE (`npm run dev`). "After backup" is gone, the deleted page is back, the picture shows.
- [ ] **Backups** lists a "Safety backup, made before a restore". Use **Add its pages as copies**
      on it: "After backup" returns inside a "From backup …" folder.

## Export (6f)
- [ ] On the page with the picture and sticky note: export **PDF**, **Web page**, **Markdown**, **Plain text**.
- [ ] PDF opens, text readable, picture and note present, no cut-off lines.
- [ ] The web page opens in your browser, picture inside, links clickable.
- [ ] The Markdown opens in Notepad and looks sensible. The dialog told you the picture was listed by name.
- [ ] The Export button is greyed out while the page shows unsaved changes.

## Import (6g)
- [ ] Edit the exported `.md` in Notepad (add a `## Heading` and a `- [ ] task`). **Notebooks → Import…**
      choose it plus a `.txt` and a `.png`. The `.png` is listed as not imported, with a reason.
- [ ] A new "Imported …" folder holds the pages; headings, bold and the task list came through.
- [ ] Search finds words from the imported pages.

## Looks (all screens)
- [ ] Open Recovery, Backups, the Export and Import dialogs, and the 3-button restore dialog in
      **Paper** and **Ink**: text readable, nothing cut off, buttons not overlapping when the window is narrow.
- [ ] Keyboard only: Tab reaches every button; Esc closes each dialog; the first focus is on the
      safe choice ("Keep what I have", "Cancel").

Anything that fails: note the step, what you saw, and (if there was one) the red message.
