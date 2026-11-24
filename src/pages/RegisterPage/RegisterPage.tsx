import { useState } from 'react';
import { Link } from 'react-router-dom';
import ApiError from '../../api/ApiError';
import type {
  RegisterCredentials,
  RegisterFieldErrors,
} from '../../types/auth';
import Message from '../../components/atoms/Message/Message';
import RegisterForm from '../../components/organisms/RegisterForm/RegisterForm';
import AuthTemplate from '../../components/templates/AuthTemplate/AuthTemplate';

type RegisterPageProps = {
  register: (credentials: RegisterCredentials) => Promise<void>;
};

const getErrorMessage = (error: unknown) => {
  if (error instanceof Error && error.message) {
    return error.message;
  }

  return 'Unable to create the account. Try again.';
};

const getRegisterFieldErrors = (error: unknown): RegisterFieldErrors => {
  if (!(error instanceof ApiError) || !error.fields) {
    return {};
  }

  return {
    displayName: error.fields.displayName,
    email: error.fields.email,
    password: error.fields.password,
  };
};

function RegisterPage({ register }: RegisterPageProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [submitError, setSubmitError] = useState<string>();
  const [fieldErrors, setFieldErrors] = useState<RegisterFieldErrors>({});
  const [isRegistered, setIsRegistered] = useState(false);

  const handleRegister = async (credentials: RegisterCredentials) => {
    if (isLoading) {
      return;
    }

    setIsLoading(true);
    setSubmitError(undefined);
    setFieldErrors({});

    try {
      await register(credentials);
      setIsRegistered(true);
    } catch (error: unknown) {
      setFieldErrors(getRegisterFieldErrors(error));
      setSubmitError(getErrorMessage(error));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthTemplate
      title="Create account"
      description="Register a new account, then log in."
    >
      {isRegistered ? (
        <Message variant="success">
          Account created successfully. You can now log in.
        </Message>
      ) : (
        <RegisterForm
          isLoading={isLoading}
          submitError={submitError}
          fieldErrors={fieldErrors}
          onFieldChange={(field) => {
            setFieldErrors((currentErrors) => ({
              ...currentErrors,
              [field]: undefined,
            }));
            setSubmitError(undefined);
          }}
          onSubmit={handleRegister}
        />
      )}

      <p className="auth-template__footer">
        Already have an account? <Link to="/login">Log in</Link>
      </p>
    </AuthTemplate>
  );
}

export default RegisterPage;
