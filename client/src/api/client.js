import axios from 'axios';

export const TOKEN_KEY = 'compy_token';

export const api = axios.create({ baseURL: '/api' });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (r) => r,
  (err) => {
    if (err.response?.status === 401 && !err.config.url.includes('/auth/login')) {
      localStorage.removeItem(TOKEN_KEY);
      if (!location.pathname.startsWith('/login')) location.href = '/login';
    }
    return Promise.reject(err);
  }
);

/* Last answer per GET, kept in memory only, so a page opened before shows at once while it refreshes. */
const answers = new Map();
const inFlight = new Map();
let session = 0;

export const cacheKey = (path, params) => `${path}?${JSON.stringify(params || {})}`;
export const cached = (key) => answers.get(key);
export const setCached = (key, data) => answers.set(key, data);
export const clearCache = () => {
  session++;
  answers.clear();
  inFlight.clear();
};

/** GET that remembers its answer. With `share`, the same request already on its way is reused instead of sent again. */
export function getShared(path, params, { share = true } = {}) {
  const key = cacheKey(path, params);
  if (share && inFlight.has(key)) return inFlight.get(key);
  const mine = session;
  const p = api
    .get(path, { params })
    .then((r) => {
      if (mine === session && inFlight.get(key) === p) answers.set(key, r.data);
      return r.data;
    })
    .finally(() => {
      if (inFlight.get(key) === p) inFlight.delete(key);
    });
  inFlight.set(key, p);
  return p;
}

export const errMsg = (e) => e?.response?.data?.message || e?.message || 'Something went wrong';

/** Download a file from an authenticated endpoint. */
export async function download(path, params, fallbackName = 'download') {
  const res = await api.get(path, { params, responseType: 'blob' });
  const cd = res.headers['content-disposition'] || '';
  const name = /filename="?([^";]+)"?/.exec(cd)?.[1] || fallbackName;
  const url = URL.createObjectURL(res.data);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
