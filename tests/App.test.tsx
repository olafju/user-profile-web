import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App';
import ApiError from '../src/api/ApiError';
import { login, logout, register } from '../src/api/authApi';
import {
  deleteAccount,
  getProfile,
  updateProfile,
} from '../src/api/profileApi';
import {
  createProduct,
  deleteProduct,
  getProducts,
  updateProduct,
} from '../src/api/productApi';
import SessionProvider from '../src/session/SessionProvider';
import type { UserProfile } from '../src/types/profile';

vi.mock('../src/api/authApi', () => ({
  login: vi.fn(),
  logout: vi.fn(),
  register: vi.fn(),
}));

vi.mock('../src/api/profileApi', () => ({
  deleteAccount: vi.fn(),
  getProfile: vi.fn(),
  updateProfile: vi.fn(),
}));

vi.mock('../src/api/productApi', () => ({
  createProduct: vi.fn(),
  deleteProduct: vi.fn(),
  getProducts: vi.fn(),
  updateProduct: vi.fn(),
}));

const profile: UserProfile = {
  id: 'user-1',
  email: 'olaf@example.com',
  displayName: 'Olaf',
  bio: 'Frontend developer',
};

const createToken = (role: 'user' | 'admin') => {
  const payload = btoa(JSON.stringify({ role }))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

  return `header.${payload}.signature`;
};

const renderApp = (initialPath = '/login') => {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <SessionProvider>
        <App />
      </SessionProvider>
    </MemoryRouter>,
  );
};

const submitLogin = async () => {
  const user = userEvent.setup();

  await user.type(screen.getByLabelText('Email'), profile.email);
  await user.type(screen.getByLabelText('Password'), 'secret123');
  await user.click(screen.getByRole('button', { name: 'Log in' }));

  return user;
};

const renderLoggedInApp = async () => {
  vi.mocked(login).mockResolvedValue({
    token: 'access-token',
    expiresAt: '2026-10-06T12:00:00.000Z',
    refreshToken: 'refresh-token',
    refreshExpiresAt: '2026-12-06T12:00:00.000Z',
    user: profile,
  });

  renderApp();
  const user = await submitLogin();
  await screen.findByRole('heading', { name: 'Profile' });

  return user;
};

describe('App', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    localStorage.clear();
    vi.mocked(getProducts).mockResolvedValue({
      items: [
        {
          id: 'product-1',
          name: 'Wireless Mouse',
          description: 'Compact wireless mouse.',
          price: 129.99,
          quantity: 24,
          addedAt: '2026-11-17T09:30:00Z',
        },
      ],
      page: 1,
      limit: 10,
      total: 1,
    });
    vi.mocked(createProduct).mockResolvedValue({
      id: 'product-2',
      name: 'Coffee',
      description: 'Arabica beans',
      price: 49.99,
      quantity: 12,
      addedAt: '2026-11-17T10:00:00Z',
    });
    vi.mocked(updateProduct).mockResolvedValue({
      id: 'product-1',
      name: 'Updated Mouse',
      description: 'Compact wireless mouse.',
      price: 119.99,
      quantity: 20,
      addedAt: '2026-11-17T09:30:00Z',
    });
    vi.mocked(deleteProduct).mockResolvedValue(undefined);
  });

  it('redirects a visitor without a session to the login page', async () => {
    renderApp('/profile');

    expect(
      await screen.findByRole('heading', { name: 'Welcome back' }),
    ).toBeInTheDocument();
  });

  it('shows the public product catalogue without a session', async () => {
    renderApp('/products');

    expect(
      await screen.findByRole('heading', { name: 'Products' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('Wireless Mouse')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Add product' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Log out' }),
    ).not.toBeInTheDocument();
  });

  it('lets an administrator create a product', async () => {
    const adminToken = createToken('admin');
    vi.mocked(login).mockResolvedValue({
      token: adminToken,
      expiresAt: '2026-11-17T12:00:00.000Z',
      refreshToken: 'refresh-token',
      refreshExpiresAt: '2026-12-17T12:00:00.000Z',
      user: profile,
    });

    renderApp();
    const user = await submitLogin();
    await user.click(
      await screen.findByRole('link', { name: 'Admin' }),
    );

    expect(
      await screen.findByRole('heading', { name: 'Admin panel' }),
    ).toBeInTheDocument();

    await user.type(screen.getByLabelText('Name'), 'Coffee');
    await user.type(screen.getByLabelText('Description'), 'Arabica beans');
    await user.type(screen.getByLabelText('Price'), '49.99');
    await user.type(screen.getByLabelText('Quantity'), '12');
    await user.click(screen.getByRole('button', { name: 'Add product' }));

    expect(createProduct).toHaveBeenCalledWith(adminToken, {
      name: 'Coffee',
      description: 'Arabica beans',
      price: 49.99,
      quantity: 12,
    });
    expect(
      await screen.findByText('Product created successfully.'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Name')).toHaveValue('');
    expect(screen.getByLabelText('Description')).toHaveValue('');
  });

  it('logs in, displays the profile and stores the token', async () => {
    await renderLoggedInApp();

    expect(login).toHaveBeenCalledWith({
      email: profile.email,
      password: 'secret123',
    });
    expect(
      screen.getByRole('navigation', { name: 'Main navigation' }),
    ).toBeInTheDocument();
    expect(screen.getByDisplayValue(profile.displayName)).toBeInTheDocument();
    expect(localStorage.getItem('user-profile-token')).toBe('access-token');
    expect(localStorage.getItem('user-profile-refresh-token')).toBe(
      'refresh-token',
    );
  });

  it('shows login field errors without clearing credentials', async () => {
    vi.mocked(login).mockRejectedValue(
      new ApiError('Correct the highlighted fields.', 422, 'validation_failed', {
        email: 'This email is not allowed.',
        password: 'This password is not allowed.',
      }),
    );

    renderApp();
    const user = await submitLogin();

    expect(await screen.findByText('This email is not allowed.')).toBeInTheDocument();
    expect(screen.getByText('This password is not allowed.')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveValue(profile.email);
    expect(screen.getByLabelText('Password')).toHaveValue('secret123');

    await user.type(screen.getByLabelText('Email'), 'x');

    expect(screen.queryByText('This email is not allowed.')).not.toBeInTheDocument();
    expect(screen.getByText('This password is not allowed.')).toBeInTheDocument();
  });

  it('prevents a second login request while the first one is pending', async () => {
    let finishLogin: (() => void) | undefined;
    vi.mocked(login).mockImplementation(
      () =>
        new Promise((resolve) => {
          finishLogin = () =>
            resolve({
              token: 'access-token',
              expiresAt: '2026-11-24T12:00:00.000Z',
              refreshToken: 'refresh-token',
              refreshExpiresAt: '2026-12-24T12:00:00.000Z',
              user: profile,
            });
        }),
    );

    renderApp();
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Email'), profile.email);
    await user.type(screen.getByLabelText('Password'), 'secret123');
    await user.click(screen.getByRole('button', { name: 'Log in' }));

    const pendingButton = screen.getByRole('button', {
      name: 'Logging inLogging in...',
    });
    expect(pendingButton).toBeDisabled();
    await user.click(pendingButton);
    expect(login).toHaveBeenCalledOnce();

    await act(async () => {
      finishLogin?.();
    });
    expect(
      await screen.findByRole('heading', { name: 'Profile' }),
    ).toBeInTheDocument();
  });

  it('registers a new account without starting a session', async () => {
    vi.mocked(register).mockResolvedValue({
      message: 'Account created.',
      user: {
        ...profile,
        bio: '',
      },
    });
    const user = userEvent.setup();

    renderApp();

    await user.click(screen.getByRole('link', { name: 'Create one' }));
    await user.type(screen.getByLabelText('Display name'), 'New User');
    await user.type(screen.getByLabelText('Email'), 'new@example.com');
    await user.type(screen.getByLabelText('Password'), 'password123');
    await user.type(screen.getByLabelText('Repeat password'), 'password123');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(register).toHaveBeenCalledWith({
      displayName: 'New User',
      email: 'new@example.com',
      password: 'password123',
    });
    expect(
      await screen.findByText(
        'Account created successfully. You can now log in.',
      ),
    ).toBeInTheDocument();
    expect(localStorage.getItem('user-profile-token')).toBeNull();
    expect(localStorage.getItem('user-profile-refresh-token')).toBeNull();
  });

  it('shows registration field errors without clearing entered data', async () => {
    vi.mocked(register).mockRejectedValue(
      new ApiError('Correct the highlighted fields.', 422, 'validation_failed', {
        displayName: 'This display name is unavailable.',
        email: 'This email is already registered.',
      }),
    );
    const user = userEvent.setup();

    renderApp('/register');
    await user.type(screen.getByLabelText('Display name'), 'Existing User');
    await user.type(screen.getByLabelText('Email'), 'existing@example.com');
    await user.type(screen.getByLabelText('Password'), 'password123');
    await user.type(screen.getByLabelText('Repeat password'), 'password123');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(
      await screen.findByText('This display name is unavailable.'),
    ).toBeInTheDocument();
    expect(screen.getByText('This email is already registered.')).toBeInTheDocument();
    expect(screen.getByLabelText('Display name')).toHaveValue('Existing User');
    expect(screen.getByLabelText('Email')).toHaveValue('existing@example.com');

    await user.type(screen.getByLabelText('Display name'), ' 2');

    expect(
      screen.queryByText('This display name is unavailable.'),
    ).not.toBeInTheDocument();
    expect(screen.getByText('This email is already registered.')).toBeInTheDocument();
  });

  it('returns to the protected page after logging in', async () => {
    vi.mocked(login).mockResolvedValue({
      token: 'access-token',
      expiresAt: '2026-10-06T12:00:00.000Z',
      refreshToken: 'refresh-token',
      refreshExpiresAt: '2026-12-06T12:00:00.000Z',
      user: profile,
    });

    renderApp('/bar-2');

    expect(
      await screen.findByRole('heading', { name: 'Welcome back' }),
    ).toBeInTheDocument();

    await submitLogin();

    expect(await screen.findByText('Bar 2 works')).toBeInTheDocument();
  });

  it('redirects a regular user away from the admin panel', async () => {
    localStorage.setItem('user-profile-token', createToken('user'));
    vi.mocked(getProfile).mockResolvedValue(profile);

    renderApp('/admin');

    await screen.findByDisplayValue(profile.displayName);
    expect(
      screen.getByRole('heading', { name: 'Profile' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'Admin' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Add product' }),
    ).not.toBeInTheDocument();
  });

  it('returns an administrator to the admin panel after logging in', async () => {
    vi.mocked(login).mockResolvedValue({
      token: createToken('admin'),
      expiresAt: '2026-11-24T12:00:00.000Z',
      refreshToken: 'refresh-token',
      refreshExpiresAt: '2026-12-24T12:00:00.000Z',
      user: profile,
    });

    renderApp('/admin');
    await submitLogin();

    expect(
      await screen.findByRole('heading', { name: 'Admin panel' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Admin' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Add product' }),
    ).toBeInTheDocument();
  });

  it('restores the profile from a stored token', async () => {
    localStorage.setItem('user-profile-token', 'stored-token');
    vi.mocked(getProfile).mockResolvedValue(profile);

    renderApp('/profile');

    expect(
      await screen.findByDisplayValue(profile.displayName),
    ).toBeInTheDocument();
    expect(getProfile).toHaveBeenCalledWith('stored-token');
  });

  it('shows a profile loading error and retries the request', async () => {
    const user = userEvent.setup();
    localStorage.setItem('user-profile-token', 'stored-token');
    vi.mocked(getProfile)
      .mockRejectedValueOnce(new Error('Unable to load the profile.'))
      .mockResolvedValueOnce(profile);

    renderApp('/profile');

    expect(
      screen.getByRole('status', { name: 'Loading profile' }),
    ).toBeInTheDocument();
    expect(
      await screen.findByText('Unable to load the profile.'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(
      await screen.findByDisplayValue(profile.displayName),
    ).toBeInTheDocument();
    expect(getProfile).toHaveBeenCalledTimes(2);
  });

  it('synchronizes the session when the page regains focus', async () => {
    vi.mocked(getProfile).mockResolvedValue(profile);
    renderApp();

    expect(
      await screen.findByRole('heading', { name: 'Welcome back' }),
    ).toBeInTheDocument();

    act(() => {
      localStorage.setItem('user-profile-token', 'stored-token');
      window.dispatchEvent(new Event('focus'));
    });

    expect(
      await screen.findByDisplayValue(profile.displayName),
    ).toBeInTheDocument();
    expect(getProfile).toHaveBeenCalledWith('stored-token');
  });

  it('navigates between the dashboard and profile', async () => {
    const user = await renderLoggedInApp();

    await user.click(screen.getByRole('link', { name: 'Dashboard' }));

    expect(
      await screen.findByRole('heading', { name: 'Dashboard' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Card 1' })).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Products' }));

    expect(
      await screen.findByRole('heading', { name: 'Products' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('Wireless Mouse')).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Bar 2' }));

    expect(await screen.findByText('Bar 2 works')).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Open profile' }));

    expect(
      await screen.findByRole('heading', { name: 'Profile' }),
    ).toBeInTheDocument();
    expect(screen.getByDisplayValue(profile.displayName)).toBeInTheDocument();
  });

  it('ends the session when the API returns 401', async () => {
    vi.mocked(getProfile).mockRejectedValue(
      new ApiError('Session expired.', 401),
    );
    const user = await renderLoggedInApp();

    await user.click(screen.getByRole('button', { name: 'Refresh profile' }));

    expect(
      await screen.findByRole('heading', { name: 'Welcome back' }),
    ).toBeInTheDocument();
    expect(localStorage.getItem('user-profile-token')).toBeNull();
    expect(localStorage.getItem('user-profile-refresh-token')).toBeNull();
  });

  it('shows profile field errors without clearing entered values', async () => {
    const user = await renderLoggedInApp();
    const displayNameInput = screen.getByLabelText('Display name');
    const bioInput = screen.getByLabelText('Bio');

    vi.mocked(updateProfile).mockRejectedValue(
      new ApiError(
        'Correct the highlighted fields.',
        422,
        'validation_failed',
        {
          displayName: 'This display name is unavailable.',
          bio: 'The bio contains unsupported text.',
        },
      ),
    );

    await user.clear(displayNameInput);
    await user.type(displayNameInput, 'Existing name');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(updateProfile).toHaveBeenCalledWith('access-token', {
      displayName: 'Existing name',
      bio: profile.bio,
    });
    expect(
      await screen.findByText('This display name is unavailable.'),
    ).toBeInTheDocument();
    expect(screen.getByText('The bio contains unsupported text.')).toBeInTheDocument();
    expect(displayNameInput).toHaveValue('Existing name');
    expect(displayNameInput).toHaveAttribute('aria-invalid', 'true');
    expect(bioInput).toHaveAttribute('aria-invalid', 'true');

    await user.type(displayNameInput, ' 2');

    expect(
      screen.queryByText('This display name is unavailable.'),
    ).not.toBeInTheDocument();
    expect(screen.getByText('The bio contains unsupported text.')).toBeInTheDocument();
  });

  it('logs out and removes the stored token', async () => {
    vi.mocked(logout).mockResolvedValue(undefined);
    const user = await renderLoggedInApp();

    await user.click(screen.getByRole('button', { name: 'Log out' }));

    expect(logout).toHaveBeenCalledWith('access-token');
    expect(
      await screen.findByRole('heading', { name: 'Welcome back' }),
    ).toBeInTheDocument();
    expect(localStorage.getItem('user-profile-token')).toBeNull();
    expect(localStorage.getItem('user-profile-refresh-token')).toBeNull();
  });

  it('deletes the account and ends the session', async () => {
    vi.mocked(deleteAccount).mockResolvedValue(undefined);
    const user = await renderLoggedInApp();

    await user.type(
      screen.getByLabelText('Current password'),
      'password123',
    );
    await user.click(
      screen.getByRole('checkbox', {
        name: 'I understand that this action cannot be undone.',
      }),
    );
    await user.click(screen.getByRole('button', { name: 'Delete account' }));

    expect(deleteAccount).toHaveBeenCalledWith(
      'access-token',
      'password123',
    );
    expect(
      await screen.findByRole('heading', { name: 'Welcome back' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Your account has been deleted.')).toBeInTheDocument();
    expect(localStorage.getItem('user-profile-token')).toBeNull();
    expect(localStorage.getItem('user-profile-refresh-token')).toBeNull();
  });

  it('shows a delete-account password error without clearing the password', async () => {
    vi.mocked(deleteAccount).mockRejectedValue(
      new ApiError('Correct the highlighted fields.', 422, 'validation_failed', {
        password: 'The password is invalid.',
      }),
    );
    const user = await renderLoggedInApp();
    const passwordInput = screen.getByLabelText('Current password');

    await user.type(passwordInput, 'password123');
    await user.click(
      screen.getByRole('checkbox', {
        name: 'I understand that this action cannot be undone.',
      }),
    );
    await user.click(screen.getByRole('button', { name: 'Delete account' }));

    expect(await screen.findByText('The password is invalid.')).toBeInTheDocument();
    expect(passwordInput).toHaveValue('password123');
    await waitFor(() => expect(passwordInput).not.toBeDisabled());
  });
});
