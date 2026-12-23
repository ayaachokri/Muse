import { EditorContent, useEditor, useEditorState, type JSONContent } from '@tiptap/react'
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import { Selection } from '@tiptap/pm/state'
import { Link, useBlocker, useNavigate } from 'react-router'
import { countWords, type NoteDoc } from '@shared/model/noteDoc'
import type { Note } from '@shared/model/notes'
import type { PageView } from '@shared/model/viewState'
import { isAllowedExternalUrl } from '@shared/security'
import { Button, Dialog, IconButton } from '../../design-system'
import { ConfirmDelete } from '../notebooks/ConfirmDelete'
import { formatWordCount } from '../notebooks/formatNoteDate'
import { buildExtensions } from './extensions'
import { AppearanceIcon, BackIcon, ExportIcon, RibbonIcon, TearOutIcon } from './icons'
import { AppearanceTray } from './AppearanceTray'
import { CustomizePanel } from './CustomizePanel'
import { LinkBar } from './LinkBar'
import { ExportDialog } from './ExportDialog'
import { SaveTag } from './SaveTag'
import {
  initialSession,
  isDirty,
  sessionReducer,
  statusOf,
  type SessionAction
} from './sessionReducer'
import { Toolbar } from './Toolbar'
import { usePresets } from '../presets/PresetsProvider'
import { useAppearance } from './useAppearance'
import { DeskTray } from '../objects/DeskTray'
import { ObjectLayer } from '../objects/ObjectLayer'
import { ObjectsPanel } from '../objects/ObjectsPanel'
import type { NewObjectSpec } from '../objects/objectsState'
import { pageHeightFor } from '../objects/transform'
import { useMarquee } from '../objects/useMarquee'
import { usePersistedView } from './usePersistedView'
import { useAutosave } from './useAutosave'
import { usePictures } from '../objects/usePictures'
import { useObjects } from '../objects/useObjects'
import { useWindowCloseGuard } from './useWindowCloseGuard'
import { toPageStyle } from '../../themes/noteTheme'
import styles from './NoteEditor.module.css'
import themed from './ThemedPage.module.css'

const BRIDGE_DOWN = { code: 'INTERNAL', message: 'Could not reach MUSE’s storage.' }

/* Editor blocks are immutable, so only the block being typed in has to be counted again. */
const blockWords = new WeakMap<object, number>()
function liveWordCount(doc: ProseMirrorNode): number {
  let total = 0
  doc.forEach((block) => {
    let n = blockWords.get(block)
    if (n === undefined) {
      n = countWords(block.textBetween(0, block.content.size, '\n'))
      blockWords.set(block, n)
    }
    total += n
  })
  return total
}

/**
 * One open page: title, rich-text body, saving.
 *
 * The page saves itself shortly after editing pauses, and on Ctrl+S or the Save key. Leaving the
 * page saves first and stays put if that fails.
 */
export function NoteEditor({
  note,
  startFocused,
  initialView
}: {
  note: Note
  startFocused: boolean
  /** Zoom and Arrange mode as the page was last left. */
  initialView: PageView
}) {
  const [session, setSession] = useState(() => initialSession(note.revision, note.updatedAt))
  // The refs below are the source of truth for save logic: they change the instant something
  // happens, while React state only catches up on the next render.
  const sessionRef = useRef(session)
  const titleRef = useRef(note.title)
  const inFlight = useRef<Promise<boolean> | null>(null)
  const [title, setTitle] = useState(note.title)
  const [link, setLink] = useState<{ href: string; hasLink: boolean } | null>(null)
  const [leaveFailed, setLeaveFailed] = useState(false)
  const [isFavorite, setIsFavorite] = useState(note.isFavorite)
  const [actionError, setActionError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<null | { busy: boolean; error: string | null }>(null)
  const navigate = useNavigate()
  const titleInput = useRef<HTMLInputElement>(null)
  const actionsRef = useRef<HTMLDivElement>(null)

  const apply = useCallback((action: SessionAction) => {
    sessionRef.current = sessionReducer(sessionRef.current, action)
    setSession(sessionRef.current)
  }, [])

  // The page's look. Applying or resetting counts as an edit (so Ctrl+S, leaving and the close
  // prompt all cover it), and is saved with the content but kept apart from it.
  const appearance = useAppearance(note.style, () => apply({ type: 'edited' }))
  const presets = usePresets()

  // Sticky notes, shapes and pictures on the page. Changing them counts as an edit like any other
  // and they save with the page; selecting one does not.
  const markEdited = useCallback(() => apply({ type: 'edited' }), [apply])
  const objects = useObjects(note.objects, markEdited)
  const objectsRef = objects.objectsRef
  const [zoom, setZoom] = useState(initialView.zoom)
  const [deskOpen, setDeskOpen] = useState(true)
  const [exporting, setExporting] = useState(false)
  // Arrange mode: the text is read-only so objects, behind it as well as in front, can be handled.
  const [arrange, setArrange] = useState(initialView.arrange)
  const [snap, setSnap] = useState(true)
  const sheetRef = useRef<HTMLElement>(null)
  // The sticky note or text box whose words are being written in place, if any.
  const [editingId, setEditingId] = useState<string | null>(null)
  const startEditing = useCallback((id: string) => setEditingId(id), [])
  // A short message in the Desk bar: an undo, or why a picture could not be added.
  // A page left in Arrange mode reopens in it. Say so, so locked text is never a surprise.
  const [notice, setNotice] = useState<string | null>(
    initialView.arrange ? 'Arrange mode is on · Esc to go back to writing' : null
  )
  const noticeTimer = useRef<number | undefined>(undefined)
  const say = useCallback((text: string) => {
    setNotice(text)
    window.clearTimeout(noticeTimer.current)
    noticeTimer.current = window.setTimeout(() => setNotice(null), 6000)
  }, [])
  useEffect(() => {
    if (initialView.arrange) noticeTimer.current = window.setTimeout(() => setNotice(null), 9000)
    return () => window.clearTimeout(noticeTimer.current)
  }, [initialView.arrange])
  usePersistedView(note.id, zoom, arrange)
  const stopEditing = useCallback((id: string, reason: 'escape' | 'blur') => {
    setEditingId((current) => (current === id ? null : current))
    // After Esc the keyboard stays with the note, so Enter can start writing again.
    if (reason === 'escape') {
      requestAnimationFrame(() =>
        sheetRef.current
          ?.querySelector<HTMLElement>(`[data-object-id="${id}"]`)
          ?.focus({ preventScroll: true })
      )
    }
  }, [])
  const marquee = useMarquee({
    zoom,
    always: arrange,
    // In Arrange mode a marquee can reach behind the text; otherwise only what sits in front.
    getObjects: () =>
      arrange
        ? objectsRef.current.objects
        : objectsRef.current.objects.filter((o) => o.layer === 'above'),
    onPick: objects.selectMany,
    // Move the keyboard to the first picked object, so arrows, resize and rotate work at once.
    onPicked: (ids) =>
      requestAnimationFrame(() =>
        sheetRef.current
          ?.querySelector<HTMLElement>(`[data-object-id="${ids[0]}"]`)
          ?.focus({ preventScroll: true })
      )
  })
  const styleRef = appearance.styleRef
  // When the picker closes its own buttons disappear, so hand focus back to the button that opened it.
  const closePicker = (how: () => void) => () => {
    how()
    actionsRef.current?.querySelector('button')?.focus()
  }
  const page = useMemo(
    () => toPageStyle(appearance.renderStyle, presets.themes),
    [appearance.renderStyle, presets.themes]
  )

  // The page's width is geometry, not style: it is saved with the page the same way.
  const [width, setWidth] = useState(note.layout.width)
  const widthRef = useRef(note.layout.width)
  const changeWidth = (next: number) => {
    if (next === widthRef.current) return
    widthRef.current = next
    setWidth(next)
    apply({ type: 'edited' })
  }

  const extensions = useMemo(() => buildExtensions(), [])
  const editor = useEditor({
    extensions,
    content: note.content as JSONContent,
    onUpdate: () => apply({ type: 'edited' }),
    editorProps: {
      attributes: {
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-label': 'Page text',
        spellcheck: 'true'
      },
      // Ctrl/Cmd+click opens a link; a plain click just places the caret.
      handleClick: (_view, _pos, event) => {
        if (!(event.ctrlKey || event.metaKey)) return false
        const anchor = (event.target as HTMLElement).closest('a')
        if (anchor && isAllowedExternalUrl(anchor.href)) {
          window.open(anchor.href, '_blank', 'noopener,noreferrer')
          return true
        }
        return false
      }
    }
  })

  const live = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      empty: e.isEmpty,
      words: liveWordCount(e.state.doc)
    })
  })

  // ───────── saving ─────────
  const save = useCallback(async (): Promise<boolean> => {
    for (;;) {
      const pending = inFlight.current
      if (!pending) break
      if (!(await pending)) return false
    }
    if (!isDirty(sessionRef.current)) return true

    const run = (async (): Promise<boolean> => {
      const seq = sessionRef.current.editSeq
      const sentTitle = titleRef.current
      apply({ type: 'saveStarted' })
      let result
      try {
        result = await window.muse.notes.save({
          id: note.id,
          expectedRevision: sessionRef.current.revision,
          title: sentTitle,
          content: editor.getJSON() as unknown as NoteDoc,
          style: styleRef.current,
          layout: { width: widthRef.current },
          objects: [...objectsRef.current.objects]
        })
      } catch {
        result = { ok: false as const, error: BRIDGE_DOWN }
      }
      if (result.ok) {
        apply({
          type: 'saveSucceeded',
          seq,
          revision: result.data.revision,
          savedAt: result.data.updatedAt
        })
        // Show the title exactly as stored (trimmed), unless the person kept typing meanwhile.
        if (
          document.activeElement !== titleInput.current &&
          titleRef.current === sentTitle &&
          result.data.title !== sentTitle
        ) {
          titleRef.current = result.data.title
          setTitle(result.data.title)
        }
        return true
      }
      apply({ type: 'saveFailed', code: result.error.code, message: result.error.message })
      return false
    })()

    inFlight.current = run
    try {
      return await run
    } finally {
      inFlight.current = null
    }
  }, [apply, editor, note.id, styleRef, objectsRef])

  // ───────── leaving the page ─────────
  // Going anywhere else (another note, the sidebar, Back) first saves; if that fails we stay.
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      isDirty(sessionRef.current) && currentLocation.pathname !== nextLocation.pathname
  )
  const blockerState = blocker.state
  const proceed = blocker.state === 'blocked' ? blocker.proceed : undefined
  useEffect(() => {
    if (blockerState !== 'blocked' || !proceed) return
    let alive = true
    void save().then((ok) => {
      if (!alive) return
      if (ok) proceed()
      else setLeaveFailed(true)
    })
    return () => {
      alive = false
    }
  }, [blockerState, proceed, save])

  // ───────── links ─────────
  const openLink = useCallback(() => {
    const attrs = editor.getAttributes('link') as { href?: string }
    setLink({ href: attrs.href ?? '', hasLink: editor.isActive('link') })
  }, [editor])

  const applyLink = (href: string) => {
    const inLink = editor.isActive('link')
    if (editor.state.selection.empty && !inLink) {
      // Nothing selected: write the address itself as the link text (without "mailto:").
      editor
        .chain()
        .focus()
        .insertContent({
          type: 'text',
          text: href.replace(/^mailto:/, ''),
          marks: [{ type: 'link', attrs: { href } }]
        })
        .run()
    } else {
      const chain = editor.chain().focus()
      if (inLink) chain.extendMarkRange('link')
      chain.setLink({ href }).run()
    }
    setLink(null)
  }
  const removeLink = () => {
    editor.chain().focus().extendMarkRange('link').unsetLink().run()
    setLink(null)
  }
  const closeLink = () => {
    setLink(null)
    editor.commands.focus()
  }

  // ───────── keyboard ─────────
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return
      const key = e.key.toLowerCase()
      if (key === 's') {
        e.preventDefault()
        void save()
      } else if (key === 'k') {
        e.preventDefault()
        openLink()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [save, openLink])

  useEffect(() => {
    if (startFocused) titleInput.current?.focus()
  }, [startFocused])

  // ───────── resolving a conflict (rare: two copies of MUSE editing one page) ─────────
  const keepMine = async () => {
    const fresh = await window.muse.notes.get({ id: note.id })
    if (!fresh.ok) {
      apply({ type: 'saveFailed', code: fresh.error.code, message: fresh.error.message })
      return
    }
    apply({ type: 'revisionAdopted', revision: fresh.data.revision })
    await save()
  }
  const loadSaved = async () => {
    const fresh = await window.muse.notes.get({ id: note.id })
    if (!fresh.ok) {
      apply({ type: 'saveFailed', code: fresh.error.code, message: fresh.error.message })
      return
    }
    editor.commands.setContent(fresh.data.content as JSONContent, { emitUpdate: false })
    titleRef.current = fresh.data.title
    setTitle(fresh.data.title)
    appearance.adopt(fresh.data.style)
    widthRef.current = fresh.data.layout.width
    setWidth(fresh.data.layout.width)
    objects.adopt(fresh.data.objects)
    apply({ type: 'reloaded', revision: fresh.data.revision, savedAt: fresh.data.updatedAt })
  }

  // ───────── favorite & delete ─────────
  const toggleFavorite = async () => {
    const next = !isFavorite
    setActionError(null)
    setIsFavorite(next)
    const result = await window.muse.notes
      .setFavorite({ id: note.id, value: next })
      .catch(() => null)
    if (!result?.ok) {
      setIsFavorite(!next)
      setActionError(result && !result.ok ? result.error.message : BRIDGE_DOWN.message)
    }
  }

  const deletePage = async () => {
    setDeleting({ busy: true, error: null })
    const result = await window.muse.notes.delete({ id: note.id }).catch(() => null)
    if (result && (result.ok || result.error.code === 'NOT_FOUND')) {
      // Nothing is left to save, so leaving must not try (and must not be blocked).
      apply({ type: 'discarded' })
      void navigate('/notebooks')
      return
    }
    setDeleting({
      busy: false,
      error: result && !result.ok ? result.error.message : BRIDGE_DOWN.message
    })
  }

  // ───────── closing the window ─────────
  const closeGuard = useWindowCloseGuard({ dirty: isDirty(session), save })

  const status = statusOf(session)

  useAutosave({
    editSeq: session.editSeq,
    dirty: isDirty(session),
    paused:
      status === 'conflict' || deleting !== null || closeGuard.asked || blockerState === 'blocked',
    save
  })

  // ───────── objects ─────────
  const { clearSelection } = objects
  const enterArrange = useCallback(() => {
    clearSelection()
    setArrange(true)
    editor.setEditable(false, false)
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  }, [clearSelection, editor])
  // A page that reopens in Arrange mode has read-only text until Esc, like one that was switched on.
  // (false: changing editability is not an edit, so it must not make the page "unsaved".)
  useEffect(() => {
    editor.setEditable(!arrange, false)
  }, [editor, arrange])
  const exitArrange = useCallback(() => {
    clearSelection()
    setArrange(false)
    editor.setEditable(true, false)
    editor.commands.focus()
  }, [clearSelection, editor])
  // Ctrl+Z and Ctrl+Y undo the OBJECTS when the keyboard is on an object, on the page, or in
  // Arrange mode. When it is in the page's text, in a note being written, or in any field, the
  // text keeps its own undo and this stays out of the way.
  const { undo: undoObjects, redo: redoObjects } = objects
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.defaultPrevented) return
      const key = e.key.toLowerCase()
      const isUndo = key === 'z' && !e.shiftKey
      const isRedo = key === 'y' || (key === 'z' && e.shiftKey)
      if (!isUndo && !isRedo) return
      const target = e.target instanceof Element ? e.target : null
      if (target?.closest('[data-editing], input, textarea, select, [contenteditable="true"]'))
        return
      e.preventDefault()
      say(isUndo ? undoObjects() : redoObjects())
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [undoObjects, redoObjects, say])

  // Esc anywhere leaves Arrange mode. An object that has the focus handles Esc itself first
  // (the first press lets go of the selection), so this only acts when nothing else did.
  useEffect(() => {
    if (!arrange) return
    const onEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) exitArrange()
    }
    window.addEventListener('keydown', onEscape)
    return () => window.removeEventListener('keydown', onEscape)
  }, [arrange, exitArrange])

  const chosen = objects.objects.filter((o) => objects.selected.includes(o.id))
  // Only a note that is still there and not locked can be in the middle of being written.
  const editing = objects.objects.some((o) => o.id === editingId && !o.locked) ? editingId : null
  const layersChosen = new Set(chosen.map((o) => o.layer))
  const traySelection = {
    count: chosen.length,
    free: chosen.filter((o) => !o.locked).length,
    locked: chosen.filter((o) => o.locked).length,
    layer: (layersChosen.size === 0
      ? null
      : layersChosen.size === 1
        ? [...layersChosen][0]
        : 'mixed') as 'above' | 'below' | 'mixed' | null
  }
  const toggleLock = () =>
    objects.lock(!(traySelection.count > 0 && traySelection.locked === traySelection.count))
  /** Put a new object in the middle of what is on screen, in page pixels. */
  const placement = (client?: { x: number; y: number }) => {
    const sheet = sheetRef.current
    let center = { x: widthRef.current / 2, y: 260 }
    let pageWidth = widthRef.current
    if (sheet) {
      const r = sheet.getBoundingClientRect()
      if (client) {
        // Where something was dropped: the pointer, in page pixels.
        center = { x: (client.x - r.left) / zoom, y: (client.y - r.top) / zoom }
      } else {
        const seenLeft = Math.max(r.left, 0)
        const seenRight = Math.min(r.right, window.innerWidth)
        center = {
          x: ((seenLeft + seenRight) / 2 - r.left) / zoom,
          y: (window.innerHeight * 0.55 - r.top) / zoom
        }
      }
      pageWidth = r.width / zoom
    }
    return { center, pageWidth }
  }
  const addObject = (spec: NewObjectSpec) => {
    const { center, pageWidth } = placement()
    objects.add(spec, center, pageWidth)
  }
  // Pictures come in by the picker, by dropping files on the window, and by pasting an image.
  const pictures = usePictures({
    place: (info, client) => {
      const { center, pageWidth } = placement(client)
      objects.add({ kind: 'image', asset: info }, center, pageWidth)
    },
    say
  })
  // Pressing on the page itself (not on an object) lets go of the selection.
  const clearOnPageClick = (e: React.PointerEvent) => {
    if (objects.selected.length === 0) return
    if (!(e.target instanceof Element) || !e.target.closest('[data-object-id], [data-group-box]'))
      objects.clearSelection()
  }
  // The page grows to cover its lowest object, so nothing ends up cut off or out of reach.
  const objectsHeight = pageHeightFor(objects.objects, 0, 0)
  const sheetStyle: CSSProperties = {
    ...(objectsHeight > 0 ? { minHeight: objectsHeight } : null),
    // Zoom scales the whole page. It keeps its logical width, so text never reflows.
    ...(zoom === 1 ? null : { zoom, width, marginInline: 'auto' })
  }
  const objectLayer = (layer: 'below' | 'above') => (
    <ObjectLayer
      layer={layer}
      objects={objects.objects}
      selected={objects.selected}
      zoom={zoom}
      interactive={layer === 'above' || arrange}
      arrange={arrange}
      snap={snap}
      onSelect={objects.select}
      onMove={objects.moveBy}
      onSetBoxes={objects.setBoxes}
      onTransform={objects.transform}
      onSelectAll={() => objects.selectAll(arrange)}
      onExitArrange={exitArrange}
      onLock={toggleLock}
      onReorder={objects.reorder}
      onRemoved={() => sheetRef.current?.focus({ preventScroll: true })}
      editingId={editing}
      onEdit={startEditing}
      onText={objects.setText}
      onStopEditing={stopEditing}
      onRemove={objects.remove}
      onDuplicate={objects.duplicate}
      onClearSelection={objects.clearSelection}
      onLeave={() => editor.commands.focus()}
    />
  )

  return (
    <div className={styles.stage} style={{ '--page-width': `${width}px` } as CSSProperties}>
      <nav className={styles.crumbs} aria-label="Page">
        <Link to="/notebooks" className={styles.back}>
          <BackIcon /> <span>Notebooks</span>
        </Link>
        <div className={styles.pageActions} ref={actionsRef}>
          <IconButton
            label="Choose this page’s aesthetic"
            pressed={appearance.tray !== null}
            onClick={() => (appearance.tray ? appearance.cancel() : appearance.open())}
          >
            <AppearanceIcon />
          </IconButton>
          <IconButton
            label={isFavorite ? 'Remove this page from favorites' : 'Add this page to favorites'}
            pressed={isFavorite}
            onClick={() => void toggleFavorite()}
          >
            <RibbonIcon filled={isFavorite} />
          </IconButton>
          <IconButton
            label={status === 'saved' ? 'Export this page' : 'Save the page first to export it'}
            disabled={status !== 'saved'}
            onClick={() => setExporting(true)}
          >
            <ExportIcon />
          </IconButton>
          <IconButton
            tone="danger"
            label="Delete this page"
            onClick={() => setDeleting({ busy: false, error: null })}
          >
            <TearOutIcon />
          </IconButton>
        </div>
      </nav>
      {actionError && (
        <p className={styles.actionError} role="alert">
          {actionError}
        </p>
      )}

      <div className={styles.tray}>
        <div className={styles.band} aria-hidden="true" />
        <Toolbar
          editor={editor}
          onOpenLink={openLink}
          trailing={
            <>
              <SaveTag status={status} savedAt={session.savedAt} />
              <Button
                size="sm"
                variant={status === 'saved' ? 'secondary' : 'primary'}
                disabled={status === 'saved' || status === 'saving'}
                onClick={() => void save()}
                title="Save (Ctrl+S)"
              >
                Save
              </Button>
            </>
          }
        />
        {exporting && <ExportDialog noteId={note.id} onClose={() => setExporting(false)} />}
        {link && (
          <LinkBar
            initialHref={link.href}
            hasLink={link.hasLink}
            onApply={applyLink}
            onRemove={removeLink}
            onClose={closeLink}
          />
        )}
        <DeskTray
          open={deskOpen}
          onToggle={() => setDeskOpen((v) => !v)}
          count={objects.objects.length}
          selection={traySelection}
          editing={editing !== null}
          canUndo={objects.canUndo}
          canRedo={objects.canRedo}
          onUndo={() => say(objects.undo())}
          onRedo={() => say(objects.redo())}
          notice={notice}
          onLook={() => appearance.open('objects')}
          onAddPicture={() => void pictures.pick()}
          arrange={arrange}
          onArrange={() => (arrange ? exitArrange() : enterArrange())}
          snap={snap}
          onSnap={() => setSnap((v) => !v)}
          onLock={toggleLock}
          onLayer={objects.setLayer}
          onReorder={objects.reorder}
          onAlign={objects.align}
          onDistribute={objects.distribute}
          zoom={zoom}
          onZoom={setZoom}
          onAdd={addObject}
          onDuplicate={objects.duplicate}
          onRemove={objects.remove}
        />
      </div>

      <div className={styles.viewport} data-zoomed={zoom > 1 || undefined}>
        <div
          className={`${styles.desk} ${page.themed ? themed.themed : ''}`}
          style={page.vars as CSSProperties}
        >
          <article
            ref={sheetRef}
            tabIndex={-1}
            className={styles.sheet}
            style={sheetStyle}
            onPointerDownCapture={(e) => {
              if (!marquee.start(e)) clearOnPageClick(e)
            }}
            onPointerMove={marquee.move}
            onPointerUp={marquee.end}
            onPointerCancel={marquee.cancel}
            data-role="sheet"
            data-arrange={arrange || undefined}
            data-pattern={page.pattern}
            data-frame={page.frame}
            data-shadow={page.shadow}
            data-checkbox={page.checkbox}
          >
            {objectLayer('below')}
            <div ref={marquee.boxRef} className={styles.marquee} data-layer="marquee" aria-hidden />
            <h1 style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clipPath: 'inset(50%)' }}>
              {title || 'Untitled page'}
            </h1>
            <input
              ref={titleInput}
              data-role="title"
              className={styles.title}
              type="text"
              value={title}
              maxLength={300}
              placeholder="Untitled page"
              aria-label="Page title"
              readOnly={arrange}
              autoComplete="off"
              onChange={(e) => {
                titleRef.current = e.target.value
                setTitle(e.target.value)
                apply({ type: 'edited' })
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  // Synchronously, so the very next keystroke already lands in the page text.
                  editor.view.dispatch(
                    editor.state.tr.setSelection(Selection.atStart(editor.state.doc))
                  )
                  editor.view.focus()
                }
              }}
            />

            <div
              className={styles.rule}
              data-role="rule"
              data-divider={page.divider}
              aria-hidden="true"
            >
              <span />
            </div>

            {status === 'conflict' && (
              <div className={styles.banner} role="alert">
                <p>
                  This page was changed somewhere else since you opened it. What you typed is still
                  here.
                </p>
                <div className={styles.bannerActions}>
                  <Button size="sm" variant="primary" onClick={() => void keepMine()}>
                    Keep my version
                  </Button>
                  <Button size="sm" onClick={() => void loadSaved()}>
                    Load the saved version
                  </Button>
                </div>
              </div>
            )}
            {status === 'error' && (
              <div className={styles.banner} role="alert">
                <p>
                  This page could not be saved. {session.error?.message} What you typed is still
                  here.
                </p>
                <div className={styles.bannerActions}>
                  <Button size="sm" variant="primary" onClick={() => void save()}>
                    Try again
                  </Button>
                </div>
              </div>
            )}

            <div className={styles.body} data-role="body">
              <EditorContent editor={editor} />
              {live.empty && (
                <p className={styles.hint} data-role="hint" aria-hidden="true">
                  Start writing…
                </p>
              )}
            </div>
            {objectLayer('above')}
          </article>
        </div>
      </div>

      {appearance.tray &&
        (appearance.tray.mode === 'objects' ? (
          <ObjectsPanel
            selected={chosen}
            onStyle={objects.setStyle}
            onOpacity={objects.setOpacity}
            onImage={objects.setImage}
            onMode={appearance.setMode}
            onClose={closePicker(appearance.cancel)}
          />
        ) : appearance.tray.mode === 'customize' ? (
          <CustomizePanel
            style={appearance.style}
            width={width}
            onWidth={changeWidth}
            onSet={appearance.setOverride}
            onSetMany={appearance.setOverrides}
            onReset={appearance.resetOverride}
            onClearAll={appearance.clearTweaks}
            onMode={appearance.setMode}
            onClose={closePicker(appearance.cancel)}
          />
        ) : (
          <AppearanceTray
            applied={appearance.style}
            tray={appearance.tray}
            onSelect={appearance.select}
            onKeepTweaks={appearance.setKeepTweaks}
            onApply={closePicker(appearance.apply)}
            onCancel={closePicker(appearance.cancel)}
            onReset={closePicker(appearance.reset)}
            onMode={appearance.setMode}
            onDetached={appearance.detach}
          />
        ))}

      <p className={styles.footnote}>
        {formatWordCount(live.words)} · Ctrl+S saves · Ctrl+K adds a link · Ctrl+click opens one ·
        Markdown shortcuts work: #, -, 1., [ ], ```
      </p>

      {deleting && (
        <ConfirmDelete
          name={title.trim() || 'Untitled page'}
          busy={deleting.busy}
          error={deleting.error}
          onConfirm={() => void deletePage()}
          onCancel={() => setDeleting(null)}
        />
      )}

      {closeGuard.asked && (
        <Dialog
          tag="Unsaved changes"
          title="Close MUSE?"
          tone={closeGuard.failed ? 'danger' : 'default'}
          onClose={closeGuard.keepEditing}
          actions={
            <>
              <Button
                variant="ghost"
                disabled={closeGuard.busy}
                onClick={closeGuard.closeWithoutSaving}
              >
                Close without saving
              </Button>
              <Button disabled={closeGuard.busy} onClick={closeGuard.keepEditing}>
                Keep editing
              </Button>
              <Button
                variant="primary"
                data-autofocus=""
                disabled={closeGuard.busy}
                onClick={() => void closeGuard.saveAndClose()}
              >
                {closeGuard.busy ? 'Saving…' : 'Save and close'}
              </Button>
            </>
          }
        >
          {closeGuard.failed
            ? `The page couldn’t be saved. ${session.error?.message ?? 'Something went wrong.'} MUSE is still open, and your changes are still on screen.`
            : `“${title.trim() || 'Untitled page'}” has changes that haven’t been saved.`}
        </Dialog>
      )}

      {leaveFailed && blocker.state === 'blocked' && (
        <Dialog
          tag="Not saved"
          title="This page couldn’t be saved"
          tone="danger"
          onClose={() => {
            setLeaveFailed(false)
            blocker.reset()
          }}
          actions={
            <>
              <Button
                variant="ghost"
                onClick={() => {
                  setLeaveFailed(false)
                  blocker.proceed()
                }}
              >
                Leave without saving
              </Button>
              <Button
                data-autofocus=""
                onClick={() => {
                  setLeaveFailed(false)
                  blocker.reset()
                }}
              >
                Stay on this page
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  setLeaveFailed(false)
                  void save().then((ok) => (ok ? blocker.proceed() : setLeaveFailed(true)))
                }}
              >
                Try again
              </Button>
            </>
          }
        >
          {session.error?.message ?? 'Something went wrong.'} Your changes are still on screen.
        </Dialog>
      )}
    </div>
  )
}
