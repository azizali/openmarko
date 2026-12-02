// The Location last opened in an Organization, per browser: Search and the dashboard open on it. Storage that's
// blocked just means the first Location.
const rememberKey = (orgId: string) => `seo-location-${orgId}`;

export function remembered(orgId: string): string | null {
  try {
    return localStorage.getItem(rememberKey(orgId));
  } catch {
    return null;
  }
}

export function remember(orgId: string, id: string) {
  try {
    localStorage.setItem(rememberKey(orgId), id);
  } catch {
    // Storage blocked: the choice lasts until the page reloads.
  }
}
