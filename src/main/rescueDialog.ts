import { dialog, shell } from 'electron'
import { basename } from 'node:path'
import { BACKUP_EXTENSION } from '@shared/model/backup'
import { ownBackups, restoreOverDamaged } from './backup/rescue'

/** Asks what to do about a damaged database. `true` = a backup is now in place; open again. */
export function offerRescue(userData: string, dbFileName: string, assetsDir: string): boolean {
  for (;;) {
    const newest = ownBackups(userData)[0]
    const buttons = [
      ...(newest ? ['Restore newest backup'] : []),
      'Choose a backup…',
      'Open data folder',
      'Quit'
    ]
    const choice =
      buttons[
        dialog.showMessageBoxSync({
          type: 'error',
          title: 'MUSE',
          message: 'MUSE could not open your notebook: the database is damaged.',
          detail: `Nothing has been changed. Restoring keeps the damaged files in the backups folder.${newest ? `\n\nNewest backup: ${basename(newest)}` : ''}`,
          buttons,
          defaultId: buttons.length - 1,
          cancelId: buttons.length - 1,
          noLink: true
        })
      ]
    if (choice === 'Quit' || choice === undefined) return false
    if (choice === 'Open data folder') {
      void shell.openPath(userData)
      return false
    }
    const file =
      choice === 'Restore newest backup'
        ? newest
        : dialog.showOpenDialogSync({
            properties: ['openFile'],
            filters: [{ name: 'MUSE backup', extensions: [BACKUP_EXTENSION] }]
          })?.[0]
    if (!file) continue
    try {
      restoreOverDamaged(userData, dbFileName, assetsDir, file)
      return true
    } catch (err) {
      dialog.showErrorBox('That backup could not be used', err instanceof Error ? err.message : '')
    }
  }
}
