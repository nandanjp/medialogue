/** Tells the shell the library changed, so the sidebar's shows on the go and ⌘K catch up at once. */
export const LIBRARY_CHANGED = "medialogue:library";
export const libraryChanged = (): void => void window.dispatchEvent(new Event(LIBRARY_CHANGED));
