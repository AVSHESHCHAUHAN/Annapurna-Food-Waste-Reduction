/**
 * Form validation rules, shared by every screen so the same input is judged
 * the same way everywhere. Each returns an error message, or null if valid.
 */

export function validateName(value: string): string | null {
  const v = value.trim();
  if (!v) return 'Enter your name';
  if (v.length < 2) return 'That name looks too short';
  return null;
}

export function validateEmail(value: string): string | null {
  const v = value.trim();
  if (!v) return 'Enter your email';
  // Deliberately permissive: the only real proof an address works is a
  // delivered email, so this just catches obvious typos.
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return 'Enter a valid email address';
  return null;
}

/** Indian mobile numbers: 10 digits starting 6-9. Spaces and +91 tolerated. */
export function validatePhone(value: string): string | null {
  const digits = value.replace(/\D/g, '').replace(/^91/, '');
  if (!digits) return 'Enter your phone number';
  if (digits.length !== 10) return 'Enter a 10-digit mobile number';
  if (!/^[6-9]/.test(digits)) return 'That does not look like a mobile number';
  return null;
}

export function validatePassword(value: string): string | null {
  if (!value) return 'Enter a password';
  if (value.length < 8) return 'Use at least 8 characters';
  if (!/[A-Za-z]/.test(value) || !/\d/.test(value)) return 'Include at least one letter and one number';
  return null;
}

export function validateConfirmPassword(password: string, confirm: string): string | null {
  if (!confirm) return 'Re-enter your password';
  if (password !== confirm) return 'Passwords do not match';
  return null;
}

/** Rough strength signal for the register screen's meter. */
export function passwordStrength(value: string): { score: 0 | 1 | 2 | 3; label: string } {
  if (value.length < 8) return { score: 0, label: 'Too short' };
  let score = 1;
  if (/[A-Za-z]/.test(value) && /\d/.test(value)) score++;
  if (/[^A-Za-z0-9]/.test(value) && value.length >= 10) score++;
  const labels = ['Too short', 'Weak', 'Good', 'Strong'] as const;
  return { score: score as 0 | 1 | 2 | 3, label: labels[score] };
}
