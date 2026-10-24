/**
 * The token catalog now lives in src/shared/model/tokenCatalog.ts, because the main process
 * must validate a note's customizations and may not import renderer code. This file re-exports
 * it so every existing import keeps working: there is still ONE theme system.
 */
export * from '@shared/model/tokenCatalog'
