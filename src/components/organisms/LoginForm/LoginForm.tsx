import { useState } from 'react';
import type { FormEvent } from 'react';
import type {
  LoginCredentials,
  LoginFieldErrors,
} from '../../../types/auth';
import Button from '../../atoms/Button/Button';
import Message from '../../atoms/Message/Message';
import Spinner from '../../atoms/Spinner/Spinner';
import FormField from '../../molecules/FormField/FormField';
import './LoginForm.css';

type LoginFormProps = {
  isLoading?: boolean;
  submitError?: string;
  fieldErrors?: LoginFieldErrors;
  onFieldChange?: (field: keyof LoginCredentials) => void;
  onSubmit: (credentials: LoginCredentials) => void;
};

const isValidEmail = (email: string) => {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
};

const validateLogin = (email: string, password: string) => {
  const errors: LoginFieldErrors = {};
  const trimmedEmail = email.trim();

  if (!trimmedEmail) {
    errors.email = 'Email is required.';
  } else if (!isValidEmail(trimmedEmail)) {
    errors.email = 'Enter a valid email address.';
  } else if (trimmedEmail.length > 254) {
    errors.email = 'Email must be at most 254 characters.';
  }

  if (!password) {
    errors.password = 'Password is required.';
  } else if (new TextEncoder().encode(password).length > 72) {
    errors.password = 'Password must be at most 72 bytes.';
  }

  return errors;
};

function LoginForm({
  isLoading = false,
  submitError,
  fieldErrors,
  onFieldChange,
  onSubmit,
}: LoginFormProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [validationErrors, setValidationErrors] =
    useState<LoginFieldErrors>({});
  const emailError = validationErrors.email ?? fieldErrors?.email;
  const passwordError = validationErrors.password ?? fieldErrors?.password;

  const handleEmailChange = (value: string) => {
    setEmail(value);
    setValidationErrors((currentErrors) => ({
      ...currentErrors,
      email: undefined,
    }));
    onFieldChange?.('email');
  };

  const handlePasswordChange = (value: string) => {
    setPassword(value);
    setValidationErrors((currentErrors) => ({
      ...currentErrors,
      password: undefined,
    }));
    onFieldChange?.('password');
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (isLoading) {
      return;
    }

    const errors = validateLogin(email, password);
    setValidationErrors(errors);

    if (Object.keys(errors).length > 0) {
      return;
    }

    onSubmit({ email: email.trim(), password });
  };

  return (
    <form
      className="login-form"
      aria-busy={isLoading}
      noValidate
      onSubmit={handleSubmit}
    >
      {submitError && <Message variant="error">{submitError}</Message>}

      <FormField
        id="login-email"
        label="Email"
        type="email"
        value={email}
        placeholder="you@example.com"
        disabled={isLoading}
        autoComplete="email"
        error={emailError}
        onChange={handleEmailChange}
      />

      <FormField
        id="login-password"
        label="Password"
        type="password"
        value={password}
        placeholder="Enter your password"
        disabled={isLoading}
        autoComplete="current-password"
        error={passwordError}
        onChange={handlePasswordChange}
      />

      <Button type="submit" disabled={isLoading}>
        {isLoading && <Spinner label="Logging in" />}
        {isLoading ? 'Logging in...' : 'Log in'}
      </Button>
    </form>
  );
}

export default LoginForm;
