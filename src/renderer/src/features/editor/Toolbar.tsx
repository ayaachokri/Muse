import { useEditorState, type Editor } from '@tiptap/react'
import type { ReactNode } from 'react'
import {
  BulletListIcon,
  CodeBlockIcon,
  LinkIcon,
  OrderedListIcon,
  RedoIcon,
  TaskListIcon,
  UndoIcon
} from './icons'
import styles from './Toolbar.module.css'

function Key({
  label,
  shortcut,
  active = false,
  disabled = false,
  onPress,
  className,
  children
}: {
  label: string
  shortcut?: string
  active?: boolean
  disabled?: boolean
  onPress: () => void
  className?: string
  children: ReactNode
}) {
  return (
    <button
      type="button"
      className={`${styles.key} ${className ?? ''}`}
      aria-label={label}
      aria-pressed={active}
      title={shortcut ? `${label} (${shortcut})` : label}
      disabled={disabled}
      // Keep the caret and selection in the page while a key is pressed.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onPress}
    >
      <span className={styles.glyph}>{children}</span>
    </button>
  )
}

/** The "type tray": formatting keys grouped into compartments, pressed like letterpress type. */
export function Toolbar({
  editor,
  onOpenLink,
  trailing
}: {
  editor: Editor
  onOpenLink: () => void
  /** Shown at the right end of the tray (the save status), so it stays legible on any page colour. */
  trailing?: ReactNode
}) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      h1: e.isActive('heading', { level: 1 }),
      h2: e.isActive('heading', { level: 2 }),
      h3: e.isActive('heading', { level: 3 }),
      bold: e.isActive('bold'),
      italic: e.isActive('italic'),
      bullet: e.isActive('bulletList'),
      ordered: e.isActive('orderedList'),
      task: e.isActive('taskList'),
      link: e.isActive('link'),
      code: e.isActive('codeBlock'),
      canUndo: e.can().undo(),
      canRedo: e.can().redo()
    })
  })
  const run = () => editor.chain().focus()

  return (
    <div className={styles.tray} role="toolbar" aria-label="Text formatting">
      <div className={styles.group} role="group" aria-label="Headings">
        {([1, 2, 3] as const).map((level) => (
          <Key
            key={level}
            label={`Heading ${level}`}
            active={s[`h${level}`]}
            onPress={() => run().toggleHeading({ level }).run()}
            className={styles.mono}
          >
            H<sub>{level}</sub>
          </Key>
        ))}
      </div>

      <div className={styles.group} role="group" aria-label="Emphasis">
        <Key
          label="Bold"
          shortcut="Ctrl+B"
          active={s.bold}
          onPress={() => run().toggleBold().run()}
          className={styles.bold}
        >
          B
        </Key>
        <Key
          label="Italic"
          shortcut="Ctrl+I"
          active={s.italic}
          onPress={() => run().toggleItalic().run()}
          className={styles.italic}
        >
          I
        </Key>
      </div>

      <div className={styles.group} role="group" aria-label="Lists">
        <Key label="Bulleted list" active={s.bullet} onPress={() => run().toggleBulletList().run()}>
          <BulletListIcon />
        </Key>
        <Key
          label="Numbered list"
          active={s.ordered}
          onPress={() => run().toggleOrderedList().run()}
        >
          <OrderedListIcon />
        </Key>
        <Key label="Checklist" active={s.task} onPress={() => run().toggleTaskList().run()}>
          <TaskListIcon />
        </Key>
      </div>

      <div className={styles.group} role="group" aria-label="Insert">
        <Key label="Link" shortcut="Ctrl+K" active={s.link} onPress={onOpenLink}>
          <LinkIcon />
        </Key>
        <Key label="Code block" active={s.code} onPress={() => run().toggleCodeBlock().run()}>
          <CodeBlockIcon />
        </Key>
      </div>

      <div className={styles.group} role="group" aria-label="History">
        <Key
          label="Undo"
          shortcut="Ctrl+Z"
          disabled={!s.canUndo}
          onPress={() => run().undo().run()}
        >
          <UndoIcon />
        </Key>
        <Key
          label="Redo"
          shortcut="Ctrl+Y"
          disabled={!s.canRedo}
          onPress={() => run().redo().run()}
        >
          <RedoIcon />
        </Key>
      </div>

      {trailing && <div className={styles.trailing}>{trailing}</div>}
    </div>
  )
}
