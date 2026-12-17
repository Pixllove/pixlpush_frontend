/**
 * Mirrors the backend's `toPublicAccount` in
 * pixlpush/src/modules/auth/auth.service.ts. Never contains passwordHash.
 */
export interface Account {
  id: string;
  email: string;
  name: string | null;
  /** active | blocked | deleted. Blocked customers can sign in to appeal, but cannot access project workspaces. */
  status?: 'active' | 'blocked' | 'deleted';
  emailVerified: boolean;
  /** False for Google-only accounts: they can set a first password without a current one. */
  hasPassword?: boolean;
  googleLinked?: boolean;
  /** Public MFA status; optional only for legacy fixtures and older API responses. */
  twoFactorEnabled?: boolean;
  /** Google profile photo; null or absent for accounts that never signed in with Google. */
  avatarUrl?: string | null;
  /** ISO country code ("PK"); null until set. */
  country?: string | null;
  /** IANA time zone dates are shown in; null until known. */
  timezone?: string | null;
  /** True: follow this device's time zone. */
  timezoneAuto?: boolean;
  createdAt: string;
}

/** Project membership as returned by GET /auth/me. Enum values are lowercase. */
export interface AccountProject {
  id: string;
  name: string;
  slug: string;
  status: 'active' | 'suspended' | 'deactivated' | 'deleted';
  suspensionReason: string | null;
  deactivatedAt: string | null;
  recoveryUntil: string | null;
  role: 'owner' | 'admin' | 'developer' | 'analyst' | 'read_only' | 'billing';
}

export interface CurrentUser {
  account: Account;
  projects: AccountProject[];
  activeProjectId: string | null;
  /** True when the account postponed setup before creating its first Project. */
  onboardingSkipped?: boolean;
}

export interface LoginResult {
  account: Account;
  mfaRequired?: boolean;
}

export interface MfaEnrollment {
  secret: string;
  otpauthUri: string;
  qrCodeDataUrl: string;
}

/** Every backend success response is `{ data: ... }`. */
export interface ApiEnvelope<T> {
  data: T;
}

/** Every backend error is `{ error: { code, message, details? } }`. */
export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

/** Normalized error every auth hook rejects with. */
export interface ApiError {
  status: number;
  code: string;
  message: string;
  /** Optional structured backend details, such as missing push channels. */
  details?: unknown;
  /** Field-level messages keyed by form field, from a 422 VALIDATION_ERROR. */
  fieldErrors?: Record<string, string>;
}
