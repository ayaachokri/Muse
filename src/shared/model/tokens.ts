/** A dotted token path from the token catalog, e.g. 'color.page-bg' or 'font.h1.family'. */
export type TokenPath = string
/** CSS-ready value (or a '{token.ref}'). See docs/DATA_MODEL.md §5. */
export type TokenValue = string
export type TokenMap = Partial<Record<TokenPath, TokenValue>>
