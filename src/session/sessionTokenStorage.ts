const ACCESS_TOKEN_KEY = 'user-profile-token';
const REFRESH_TOKEN_KEY = 'user-profile-refresh-token';
const SESSION_CHANGE_EVENT = 'user-profile-session-change';

const notifySessionChange = () => {
  window.dispatchEvent(new Event(SESSION_CHANGE_EVENT));
};

const getStoredAccessToken = () => localStorage.getItem(ACCESS_TOKEN_KEY);

const getStoredRefreshToken = () => localStorage.getItem(REFRESH_TOKEN_KEY);

const storeSessionTokens = (accessToken: string, refreshToken: string) => {
  localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
  localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
  notifySessionChange();
};

const clearStoredSession = () => {
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
  notifySessionChange();
};

export {
  ACCESS_TOKEN_KEY,
  REFRESH_TOKEN_KEY,
  SESSION_CHANGE_EVENT,
  clearStoredSession,
  getStoredAccessToken,
  getStoredRefreshToken,
  storeSessionTokens,
};
