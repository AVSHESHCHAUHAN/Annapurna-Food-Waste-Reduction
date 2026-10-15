import type { AccountType } from '../types';

/**
 * Which extra field each account type gets, on sign-up and on the edit
 * profile screen.
 *
 * Same principle as the marketplace: one screen, and the difference between
 * a household, a restaurant and an NGO is a table rather than three files.
 * `required` must match the server: a business account cannot be created
 * without a business name.
 */
export const ACCOUNT_EXTRA_FIELD: Record<
  AccountType,
  {
    key: 'businessName' | 'registrationId';
    label: string;
    placeholder: string;
    hint: string;
    required: boolean;
  } | null
> = {
  consumer: null,
  business: {
    key: 'businessName',
    label: 'Business name',
    placeholder: 'Sharma Restaurant',
    hint: 'This is the name shown on every listing you put up.',
    required: true,
  },
  ngo: {
    key: 'registrationId',
    label: 'Registration number (optional)',
    placeholder: 'NGO-XXXX-000',
    hint: 'Shown to businesses when you claim a donation, so they know who is collecting.',
    required: false,
  },
};
