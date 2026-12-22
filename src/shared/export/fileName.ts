const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i

/** A page title turned into a file name Windows will accept. */
export function safeFileName(title: string, fallback = 'Untitled page'): string {
  // eslint-disable-next-line no-control-regex
  let name = title.replace(/[\u0000-\u001f\u007f<>:"/\\|?*]/g, ' ').replace(/\s+/g, ' ').trim()
  name = Array.from(name).slice(0, 80).join('')
  name = name.replace(/[. ]+$/, '').replace(/^\.+/, '').trim()
  if (name === '') return fallback
  if (RESERVED.test(name.split('.')[0] ?? '')) name = `${name}_`
  return name
}
