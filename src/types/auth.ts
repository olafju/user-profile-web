import type { UserProfile } from './profile';

export type UserRole = 'user' | 'admin';

export type LoginCredentials = {
  email: string;
  password: string;
};

export type LoginFieldErrors = Partial<
  Record<keyof LoginCredentials, string>
>;

export type RegisterCredentials = LoginCredentials & {
  displayName: string;
};

export type RegisterFieldErrors = Partial<
  Record<keyof RegisterCredentials | 'confirmPassword', string>
>;

export type LoginResponse = {
  token: string;
  expiresAt: string;
  user: UserProfile;
};

export type RegisterResponse = {
  message: string;
  user: UserProfile;
};
