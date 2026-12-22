/**
 * Key-value persistence. The native Mac app provides its own storage (a JSON file in Application Support);
 * the browser, Android and the Electron dev shell use localStorage.
 */
function native() {
  return typeof window !== 'undefined' ? window.plannerNative?.storage : undefined;
}

export const storage = {
  get(key: string): string | null {
    const n = native();
    if (n) return n.get(key);
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key: string, value: string): void {
    const n = native();
    if (n) n.set(key, value);
    else localStorage.setItem(key, value);
  },
};
