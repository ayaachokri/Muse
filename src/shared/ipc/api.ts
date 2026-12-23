import type { AppInfo, DbHealth } from './contract'
import type { AppTheme, SettingKey, SettingRead, SettingWrite } from '../model/settings'
import type {
  AssetInfo,
  AssetsGetInfoRequest,
  AssetsImportBytesRequest,
  AssetsImportResponse
} from '../model/assets'
import type {
  Note,
  NoteCreateRequest,
  NoteDeleteRequest,
  NoteDeleteResponse,
  NoteGetRequest,
  NoteSaveRequest,
  NoteSaveResult,
  NoteSetFavoriteRequest,
  NoteSetFavoriteResponse,
  NotesListRequest,
  NotesListResponse
} from '../model/notes'
import type {
  ThemeCreateRequest,
  ThemeDeleteRequest,
  ThemeDeleteResponse,
  ThemeSetFavoriteRequest,
  ThemeSetFavoriteResponse,
  ThemesListResponse,
  UserTheme
} from '../model/userTheme'
import type { WindowCloseResponseRequest, WindowSetDirtyRequest } from '../model/windowClose'
import type { TrashListResponse } from '../model/trash'
import type {
  FolderCreateRequest,
  FolderUpdateRequest,
  Library,
  NoteOrganizeRequest
} from '../model/library'
import type { SearchRequest, SearchResponse } from '../model/search'
import type {
  BackupCreateResponse,
  BackupInspectRequest,
  BackupInspectResponse,
  BackupStatus
} from '../model/backup'
import type { ExportRequest, ExportResponse } from '../model/exportPage'
import type { ImportBackupPagesResponse, ImportFilesResponse } from '../model/importPages'
import type { RecoveryListResponse, RecoveryPage } from '../model/recovery'
import type { IpcResult } from './result'

/** The only surface the renderer can use to reach the outside world: `window.muse`. */
export interface MuseApi {
  app: {
    info(): Promise<IpcResult<AppInfo>>
  }
  db: {
    health(): Promise<IpcResult<DbHealth>>
  }
  window: {
    /** Recolors the native window buttons to match the app theme. */
    applyTheme(theme: AppTheme): Promise<IpcResult<{ applied: boolean }>>
    /** Tells main whether the open page has unsaved changes (guards closing the window). */
    setDirty(req: WindowSetDirtyRequest): Promise<IpcResult<{ acknowledged: true }>>
    /** The page's answer to a close request: it is showing its prompt, or the person chose. */
    closeResponse(req: WindowCloseResponseRequest): Promise<IpcResult<{ acknowledged: true }>>
    /** Called when the window is being closed while there are unsaved changes. Returns an unsubscribe function. */
    onCloseRequested(listener: () => void): () => void
  }
  settings: {
    get(key: SettingKey): Promise<IpcResult<SettingRead>>
    set(write: SettingWrite): Promise<IpcResult<SettingRead>>
  }
  notes: {
    /** Live notes, most recently edited first. */
    list(req: NotesListRequest): Promise<IpcResult<NotesListResponse>>
    get(req: NoteGetRequest): Promise<IpcResult<Note>>
    create(req: NoteCreateRequest): Promise<IpcResult<Note>>
    /** Fails with CONFLICT when `expectedRevision` is not the stored revision. */
    save(req: NoteSaveRequest): Promise<IpcResult<NoteSaveResult>>
    /** Moves the note out of sight (soft delete). The row stays in the database. */
    delete(req: NoteDeleteRequest): Promise<IpcResult<NoteDeleteResponse>>
    setFavorite(req: NoteSetFavoriteRequest): Promise<IpcResult<NoteSetFavoriteResponse>>
    search(req: SearchRequest): Promise<IpcResult<SearchResponse>>
    /** Folder, tags, pin and archive. */
    organize(req: NoteOrganizeRequest): Promise<IpcResult<{ id: string }>>
  }
  library: {
    get(): Promise<IpcResult<Library>>
    createFolder(req: FolderCreateRequest): Promise<IpcResult<{ id: string }>>
    updateFolder(req: FolderUpdateRequest): Promise<IpcResult<{ id: string }>>
    /** Its pages and subfolders move up; nothing inside is deleted. */
    deleteFolder(req: { id: string }): Promise<IpcResult<{ id: string }>>
  }
  trash: {
    list(): Promise<IpcResult<TrashListResponse>>
    restore(req: { id: string }): Promise<IpcResult<{ id: string }>>
    /** Permanent. Only pages already in the Trash are removed. */
    purge(req: { ids: string[] }): Promise<IpcResult<{ removed: number }>>
  }
  /** MUSE opens the file picker itself. Text and Markdown files become new pages in a new folder. */
  importFiles(): Promise<IpcResult<ImportFilesResponse>>
  /** Writes one saved page to a file the person picks. MUSE opens the save dialog itself. */
  exportPage(req: ExportRequest): Promise<IpcResult<ExportResponse>>
  recovery: {
    /** Pages that have earlier copies kept automatically, the most recently copied first. */
    pages(): Promise<IpcResult<{ pages: RecoveryPage[] }>>
    list(req: { noteId: string }): Promise<IpcResult<RecoveryListResponse>>
    /** Puts a copy back. What the page holds now is kept as a copy first, so this can be undone. */
    restore(req: { noteId: string; copyId: string }): Promise<IpcResult<{ id: string; revision: number }>>
  }
  backup: {
    status(): Promise<IpcResult<BackupStatus>>
    /** MUSE opens the save dialog itself. */
    create(): Promise<IpcResult<BackupCreateResponse>>
    setAuto(req: { enabled: boolean }): Promise<IpcResult<BackupStatus>>
    /** MUSE opens the folder picker itself; `useDefault` goes back to MUSE's own folder. */
    chooseFolder(req: { useDefault: boolean }): Promise<IpcResult<BackupStatus>>
    /** Unpacks and checks a backup; nothing is changed yet. */
    inspect(req: BackupInspectRequest): Promise<IpcResult<BackupInspectResponse>>
    /** Replaces everything with the inspected backup, then MUSE restarts. */
    restore(req: { token: string }): Promise<IpcResult<{ restarting: true }>>
    /** Adds the inspected backup's pages as new pages in a new folder; nothing here is replaced. */
    importPages(req: { token: string }): Promise<IpcResult<ImportBackupPagesResponse>>
    discard(req: { token: string }): Promise<IpcResult<{ done: true }>>
  }
  themes: {
    /** Saved presets (newest first) and the built-in aesthetics the person has favorited. */
    list(): Promise<IpcResult<ThemesListResponse>>
    create(req: ThemeCreateRequest): Promise<IpcResult<UserTheme>>
    /** Pages that used the preset keep its look: they carry its values as their own tweaks. */
    delete(req: ThemeDeleteRequest): Promise<IpcResult<ThemeDeleteResponse>>
    /** Favorite a built-in aesthetic (by slug) or a saved preset. */
    setFavorite(req: ThemeSetFavoriteRequest): Promise<IpcResult<ThemeSetFavoriteResponse>>
  }
  assets: {
    /** MUSE opens the file picker itself; the page never supplies a path. */
    importFromDialog(): Promise<IpcResult<AssetsImportResponse>>
    /** Dropped or pasted pictures, as bytes. Files are identified by content, not by name. */
    importBytes(req: AssetsImportBytesRequest): Promise<IpcResult<AssetsImportResponse>>
    getInfo(req: AssetsGetInfoRequest): Promise<IpcResult<AssetInfo>>
    /** MUSE asks the person before anything is removed. */
    cleanUp(): Promise<
      IpcResult<{ outcome: 'none' | 'cancelled' | 'removed'; count: number; bytes: number }>
    >
  }
}
