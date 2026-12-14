const HOST = import.meta.env.VITE_API_URL;

export const getUser = () => JSON.parse(localStorage.getItem('user'));

export async function api(path, method = 'GET', body, prefix = '/api/v1') {
  const token = getUser()?.token;
  const res = await fetch(HOST + prefix + path, {
    method,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body && JSON.stringify(body),
  });
  const json = res.status === 204 ? {} : await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && json.status === 'auth_fail' && token) {
      localStorage.removeItem('user');
      location.reload();
    }
    const detail = Object.values(json.errors || {}).flat().join(' ');
    throw new Error(detail || json.message || `Request failed (${res.status})`);
  }
  return json.data;
}