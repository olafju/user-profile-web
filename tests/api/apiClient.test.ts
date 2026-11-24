import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ApiError from '../../src/api/ApiError';
import apiRequest from '../../src/api/apiClient';
import type { ApiErrorResponse } from '../../src/api/apiTypes';
import {
  ACCESS_TOKEN_KEY,
  REFRESH_TOKEN_KEY,
} from '../../src/session/sessionTokenStorage';

const fetchMock = vi.fn<typeof fetch>();

describe('apiRequest', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('adds the access token and returns JSON data', async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ value: 'response data' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const response = await apiRequest<{ value: string }>('/api/example', {
      method: 'POST',
      token: 'access-token',
      body: JSON.stringify({ name: 'example' }),
    });

    expect(response).toEqual({ value: 'response data' });

    const [url, options] = fetchMock.mock.calls[0];
    const headers = new Headers(options?.headers);

    expect(String(url)).toMatch(/\/api\/example$/);
    expect(headers.get('Authorization')).toBe('Bearer access-token');
    expect(headers.get('Accept')).toBe('application/json');
    expect(headers.get('Content-Type')).toBe('application/json');
  });

  it('converts the stage 2 error response into ApiError', async () => {
    const errorResponse: ApiErrorResponse = {
      error: {
        code: 'validation_failed',
        message: 'Correct the highlighted fields.',
        fields: {
          title: 'Required, 3-100 characters.',
        },
      },
    };

    fetchMock.mockResolvedValue(
      new Response(JSON.stringify(errorResponse), {
        status: 422,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    await expect(apiRequest('/api/items')).rejects.toMatchObject({
      name: 'ApiError',
      message: 'Correct the highlighted fields.',
      status: 422,
      code: 'validation_failed',
      fields: {
        title: 'Required, 3-100 characters.',
      },
    });
  });

  it('still supports the previous error response format', async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          error: 'Correct the highlighted fields.',
          details: [
            { field: 'name', message: 'Product name is already in use.' },
            { field: 'price', message: 'Price is invalid.' },
          ],
        }),
        {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        },
      ),
    );

    await expect(apiRequest('/api/example')).rejects.toMatchObject({
      name: 'ApiError',
      message: 'Correct the highlighted fields.',
      status: 400,
      fields: {
        name: 'Product name is already in use.',
        price: 'Price is invalid.',
      },
    });
  });

  it('uses the first detail message when the previous format has no main error', async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({ details: [{ message: 'Invalid request.' }] }),
        {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        },
      ),
    );

    await expect(apiRequest('/api/example')).rejects.toMatchObject({
      name: 'ApiError',
      message: 'Invalid request.',
      status: 400,
    });
  });

  it('returns a readable error when the backend is unavailable', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

    await expect(apiRequest('/api/example')).rejects.toEqual(
      new ApiError('Backend is unavailable.'),
    );
  });

  it('uses one refresh request for five parallel unauthorized requests', async () => {
    localStorage.setItem(ACCESS_TOKEN_KEY, 'expired-access-token');
    localStorage.setItem(REFRESH_TOKEN_KEY, 'old-refresh-token');

    let resolveRefresh!: (response: Response) => void;
    const refreshResponse = new Promise<Response>((resolve) => {
      resolveRefresh = resolve;
    });

    fetchMock.mockImplementation((input, options) => {
      const url = String(input);
      const headers = new Headers(options?.headers);

      if (url.endsWith('/api/auth/refresh')) {
        return refreshResponse;
      }

      if (headers.get('Authorization') === 'Bearer expired-access-token') {
        return Promise.resolve(
          new Response(JSON.stringify({ error: 'Access token expired.' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }

      return Promise.resolve(
        new Response(JSON.stringify({ value: 'ok' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    });

    const requests = Array.from({ length: 5 }, () =>
      apiRequest<{ value: string }>('/api/private', {
        token: 'expired-access-token',
      }),
    );

    await vi.waitFor(() => {
      const refreshCalls = fetchMock.mock.calls.filter(([url]) =>
        String(url).endsWith('/api/auth/refresh'),
      );

      expect(refreshCalls).toHaveLength(1);
    });

    resolveRefresh(
      new Response(
        JSON.stringify({
          token: 'new-access-token',
          expiresAt: '2026-11-24T13:00:00.000Z',
          refreshToken: 'new-refresh-token',
          refreshExpiresAt: '2026-12-24T12:00:00.000Z',
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        },
      ),
    );

    await expect(Promise.all(requests)).resolves.toEqual(
      Array.from({ length: 5 }, () => ({ value: 'ok' })),
    );

    const refreshCalls = fetchMock.mock.calls.filter(([url]) =>
      String(url).endsWith('/api/auth/refresh'),
    );
    const refreshOptions = refreshCalls[0][1];

    expect(refreshCalls).toHaveLength(1);
    expect(JSON.parse(String(refreshOptions?.body))).toEqual({
      refreshToken: 'old-refresh-token',
    });
    expect(localStorage.getItem(ACCESS_TOKEN_KEY)).toBe('new-access-token');
    expect(localStorage.getItem(REFRESH_TOKEN_KEY)).toBe('new-refresh-token');
  });

  it('retries an unauthorized request only once', async () => {
    localStorage.setItem(ACCESS_TOKEN_KEY, 'expired-access-token');
    localStorage.setItem(REFRESH_TOKEN_KEY, 'refresh-token');

    fetchMock.mockImplementation((input) => {
      if (String(input).endsWith('/api/auth/refresh')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              token: 'new-access-token',
              expiresAt: '2026-11-24T13:00:00.000Z',
              refreshToken: 'new-refresh-token',
              refreshExpiresAt: '2026-12-24T12:00:00.000Z',
            }),
            {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            },
          ),
        );
      }

      return Promise.resolve(
        new Response(JSON.stringify({ error: 'Still unauthorized.' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    });

    await expect(
      apiRequest('/api/private', { token: 'expired-access-token' }),
    ).rejects.toMatchObject({
      status: 401,
      message: 'Still unauthorized.',
    });

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(
      fetchMock.mock.calls.filter(([url]) =>
        String(url).endsWith('/api/auth/refresh'),
      ),
    ).toHaveLength(1);
  });

  it('clears the session when the refresh token is rejected', async () => {
    localStorage.setItem(ACCESS_TOKEN_KEY, 'expired-access-token');
    localStorage.setItem(REFRESH_TOKEN_KEY, 'invalid-refresh-token');

    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'Access token expired.' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'Refresh token is invalid.' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

    await expect(
      apiRequest('/api/private', { token: 'expired-access-token' }),
    ).rejects.toMatchObject({
      status: 401,
      message: 'Refresh token is invalid.',
    });

    expect(localStorage.getItem(ACCESS_TOKEN_KEY)).toBeNull();
    expect(localStorage.getItem(REFRESH_TOKEN_KEY)).toBeNull();
  });
});
