// A different tab can replace the session cookie between rendering and submitting.
let viewer;
export function setViewer(id) {
  viewer = id;
}
export async function api(path, body) {
  const expected = viewer;
  const response = await fetch(
    '/api/' + path,
    body
      ? {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(expected ? { 'X-CampusHelp-Viewer': String(expected) } : {}),
          },
          body: JSON.stringify(body),
        }
      : {},
  );
  const payload = await response.json();
  if (body && expected !== viewer) throw Error('Account changed. Please try again.');
  if (!response.ok) throw Object.assign(Error(payload.error), { status: response.status });
  return payload;
}
