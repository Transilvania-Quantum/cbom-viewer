/**
 * The link back to our service, only in the copy on our website: the
 * website builds the viewer with VITE_SERVICE_URL, the page's path on the same
 * server. Any other build has no such address, and shows no link.
 */
export function serviceUrl(path: string | undefined, referrer: string, origin: string): string | undefined {
  if (!path) return undefined;
  // The website's Romanian pages have the same paths, under /ro/.
  const ro = URL.canParse(referrer) && new URL(referrer).origin === origin && new URL(referrer).pathname.startsWith('/ro/');
  return ro ? `/ro${path}` : path;
}
