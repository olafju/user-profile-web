import type { FormEvent } from 'react';
import type {
  ProfileFieldErrors,
  ProfileUpdate,
  UserProfile,
} from '../../../types/profile';
import Button from '../../atoms/Button/Button';
import Message from '../../atoms/Message/Message';
import Spinner from '../../atoms/Spinner/Spinner';
import FormField from '../../molecules/FormField/FormField';
import ReadOnlyField from '../../molecules/ReadOnlyField/ReadOnlyField';
import TextareaField from '../../molecules/TextareaField/TextareaField';
import './ProfileForm.css';

const DISPLAY_NAME_MAX_LENGTH = 80;
const BIO_MAX_LENGTH = 280;

type ProfileFormProps = {
  profile: UserProfile;
  isSaving?: boolean;
  isRefreshing?: boolean;
  errorMessage?: string;
  fieldErrors?: ProfileFieldErrors;
  successMessage?: string;
  onChange: (profile: ProfileUpdate) => void;
  onSave: () => void;
  onRefresh: () => void;
};

function ProfileForm({
  profile,
  isSaving = false,
  isRefreshing = false,
  errorMessage,
  fieldErrors,
  successMessage,
  onChange,
  onSave,
  onRefresh,
}: ProfileFormProps) {
  const isBusy = isSaving || isRefreshing;
  const normalizedDisplayName = profile.displayName.trim();
  const displayNameValidationError = !normalizedDisplayName
    ? 'Display name is required.'
    : profile.displayName.length > DISPLAY_NAME_MAX_LENGTH
      ? `Display name must be at most ${DISPLAY_NAME_MAX_LENGTH} characters.`
      : undefined;
  const bioValidationError =
    profile.bio.length > BIO_MAX_LENGTH
      ? `Bio must be at most ${BIO_MAX_LENGTH} characters.`
      : undefined;
  const displayNameError =
    displayNameValidationError ?? fieldErrors?.displayName;
  const bioError = bioValidationError ?? fieldErrors?.bio;

  const handleDisplayNameChange = (displayName: string) => {
    onChange({ displayName, bio: profile.bio });
  };

  const handleBioChange = (bio: string) => {
    onChange({ displayName: profile.displayName, bio });
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (isBusy || displayNameError || bioError) {
      return;
    }

    onSave();
  };

  return (
    <form className="profile-form" aria-busy={isBusy} onSubmit={handleSubmit}>
      <div className="profile-form__details">
        <ReadOnlyField label="ID" value={profile.id} />
        <ReadOnlyField label="Email" value={profile.email} />
      </div>

      <FormField
        id="display-name"
        label="Display name"
        type="text"
        value={profile.displayName}
        placeholder="Enter your display name"
        disabled={isBusy}
        error={displayNameError}
        onChange={handleDisplayNameChange}
      />

      <TextareaField
        id="bio"
        label="Bio"
        value={profile.bio}
        placeholder="Write something about yourself"
        disabled={isBusy}
        error={bioError}
        onChange={handleBioChange}
      />

      {errorMessage ? (
        <Message variant="error">{errorMessage}</Message>
      ) : successMessage ? (
        <Message variant="success">{successMessage}</Message>
      ) : null}

      <div className="profile-form__actions">
        <Button type="submit" disabled={isBusy}>
          {isSaving && <Spinner label="Saving profile" />}
          {isSaving ? 'Saving...' : 'Save changes'}
        </Button>
        <Button variant="secondary" disabled={isBusy} onClick={onRefresh}>
          {isRefreshing && <Spinner label="Refreshing profile" />}
          {isRefreshing ? 'Refreshing...' : 'Refresh profile'}
        </Button>
      </div>
    </form>
  );
}

export default ProfileForm;
