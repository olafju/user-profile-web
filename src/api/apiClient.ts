import ApiError from './ApiError';
import API_URL from './config';
import {
  clearStoredSession,
  getStoredAccessToken,
  getStoredRefreshToken,
  storeSessionTokens,
} from '../session/sessionTokenStorage';
import type { RefreshResponse } from '../types/auth';

type ApiRequestOptions = RequestInit & {
  token?: string;
};

let refreshPromise: Promise<string> | null = null;

const isObject = (value: unknown): value is Record<string, unknown> => {
  return typeof value === "object" && value !== null && !Array.isArray(value);
};

const getLegacyErrorFields = (
  details: unknown[],
): Record<string, string> | undefined => {
  const fields: Record<string, string> = {};

  details.forEach((detail) => {
    if (
      isObject(detail) &&
      typeof detail.field === 'string' &&
      detail.field &&
      typeof detail.message === 'string'
    ) {
      fields[detail.field] = detail.message;
    }
  });

  return Object.keys(fields).length > 0 ? fields : undefined;
};


const getRequestUrl = (path: string) => {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;

  return `${API_URL}${normalizedPath}`;
};


const getApiError = async (response: Response): Promise<ApiError> => {
  const fallbackMessage = `Request failed with status ${response.status}.`;
  const contentType = response.headers.get("content-type");

  if (!contentType?.includes("application/json")) {
    const message = await response.text();

    return new ApiError(message || fallbackMessage, response.status);
  }

  try {
    const body: unknown = await response.json();

    if (isObject(body)) {
      const error = body.error;

      // Nowy format błędów z etapu 2
      if (isObject(error) && typeof error.message === 'string') {

        const code = typeof error.code === 'string' ? error.code : null;

        const fields =
          isObject(error.fields) &&
          Object.values(error.fields).every(
            (value) => typeof value === 'string',
          )
            ? (error.fields as Record<string, string>)
            : undefined;

        return new ApiError(error.message, response.status, code, fields);
      }

      // Obsługa starszego formatu błędów
      if (Array.isArray(body.details)) {
        const firstDetail: unknown = body.details[0];
        const fields = getLegacyErrorFields(body.details);

        if (isObject(firstDetail) && typeof firstDetail.message === "string") {
          const message =
            typeof body.error === 'string'
              ? body.error
              : firstDetail.message;

          return new ApiError(message, response.status, null, fields);
        }
      }

      if (typeof body.error === "string") {
        return new ApiError(body.error, response.status);
      }

      if (typeof body.message === "string") {
        return new ApiError(body.message, response.status);
      }
    }
  } catch {
    return new ApiError(fallbackMessage, response.status);
  }

  return new ApiError(fallbackMessage, response.status);
};


const getResponseData = async <ResponseData>(response: Response) => {
  if (response.status === 204) {
    return undefined as ResponseData;
  }

  const responseText = await response.text();

  if (!responseText) {
    return undefined as ResponseData;
  }

  const contentType = response.headers.get('content-type');

  if (contentType?.includes('application/json')) {
    return JSON.parse(responseText) as ResponseData;
  }

  return responseText as ResponseData;
};

const sendRequest = async (
  path: string,
  options: RequestInit,
  token?: string,
) => {
  const { headers: customHeaders, ...requestOptions } = options;
  const headers = new Headers(customHeaders);

  headers.set('Accept', 'application/json');

  if (requestOptions.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  try {
    return await fetch(getRequestUrl(path), {
      ...requestOptions,
      headers,
    });
  } catch {
    throw new ApiError('Backend is unavailable.');
  }
};

const isRefreshResponse = (value: unknown): value is RefreshResponse => {
  return (
    isObject(value) &&
    typeof value.token === 'string' &&
    typeof value.expiresAt === 'string' &&
    typeof value.refreshToken === 'string' &&
    typeof value.refreshExpiresAt === 'string'
  );
};

const requestNewAccessToken = async () => {
  const refreshToken = getStoredRefreshToken();

  if (!refreshToken) {
    clearStoredSession();
    throw new ApiError('Session expired. Log in again.', 401);
  }

  const response = await sendRequest('/api/auth/refresh', {
    method: 'POST',
    body: JSON.stringify({ refreshToken }),
  });

  if (!response.ok) {
    const error = await getApiError(response);

    if (error.status === 400 || error.status === 401) {
      clearStoredSession();
    }

    throw error;
  }

  const refreshedSession: unknown =
    await getResponseData<unknown>(response);

  if (!isRefreshResponse(refreshedSession)) {
    clearStoredSession();
    throw new ApiError('The refresh response is invalid.', 500);
  }

  storeSessionTokens(
    refreshedSession.token,
    refreshedSession.refreshToken,
  );

  return refreshedSession.token;
};

const refreshAccessToken = () => {
  if (!refreshPromise) {
    refreshPromise = requestNewAccessToken().finally(() => {
      refreshPromise = null;
    });
  }

  return refreshPromise;
};

const apiRequest = async <ResponseData = unknown>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<ResponseData> => {
  const { token, ...requestOptions } = options;
  let response = await sendRequest(path, requestOptions, token);

  if (response.status === 401 && token) {
    const storedAccessToken = getStoredAccessToken();
    const replacementToken =
      storedAccessToken && storedAccessToken !== token
        ? storedAccessToken
        : await refreshAccessToken();

    response = await sendRequest(path, requestOptions, replacementToken);
  }

  if (!response.ok) {
    throw await getApiError(response);
  }

  return getResponseData<ResponseData>(response);
};

export default apiRequest;
