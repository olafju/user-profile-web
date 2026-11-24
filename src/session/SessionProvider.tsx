import { useCallback, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import getTokenRole from './getTokenRole';
import SessionContext from './sessionContext';
import {
  ACCESS_TOKEN_KEY,
  REFRESH_TOKEN_KEY,
  SESSION_CHANGE_EVENT,
  clearStoredSession,
  getStoredAccessToken,
  storeSessionTokens,
} from './sessionTokenStorage';

type SessionProviderProps = {
  children: ReactNode;
};

function SessionProvider({ children }: SessionProviderProps) {
  const [token, setToken] = useState<string | null>(getStoredAccessToken);
  const role = token ? getTokenRole(token) : null;

  useEffect(() => {
    const syncToken = () => {
      setToken(getStoredAccessToken());
    };

    const handleStorageChange = (event: StorageEvent) => {
      if (
        event.key === ACCESS_TOKEN_KEY ||
        event.key === REFRESH_TOKEN_KEY ||
        event.key === null
      ) {
        syncToken();
      }
    };

    window.addEventListener('storage', handleStorageChange);
    window.addEventListener(SESSION_CHANGE_EVENT, syncToken);
    window.addEventListener('focus', syncToken);
    window.addEventListener('pageshow', syncToken);

    return () => {
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener(SESSION_CHANGE_EVENT, syncToken);
      window.removeEventListener('focus', syncToken);
      window.removeEventListener('pageshow', syncToken);
    };
  }, []);

  const startSession = useCallback((newToken: string, refreshToken: string) => {
    storeSessionTokens(newToken, refreshToken);
  }, []);

  const endSession = useCallback(() => {
    clearStoredSession();
  }, []);

  return (
    <SessionContext.Provider
      value={{
        token,
        role,
        isAuthenticated: token !== null,
        startSession,
        endSession,
      }}
    >
      {children}
    </SessionContext.Provider>
  );
}

export default SessionProvider;
