import type { User } from "firebase/auth";

export const testUser = (overrides: Partial<User> = {}): User => ({
  uid: "user-1",
  displayName: null,
  email: null,
  phoneNumber: null,
  photoURL: null,
  providerId: "google.com",
  emailVerified: true,
  isAnonymous: false,
  metadata: {},
  providerData: [],
  refreshToken: "",
  tenantId: null,
  delete: async () => {},
  getIdToken: async () => "",
  getIdTokenResult: async () => ({
    token: "",
    expirationTime: "",
    authTime: "",
    issuedAtTime: "",
    signInProvider: null,
    signInSecondFactor: null,
    claims: {},
  }),
  reload: async () => {},
  toJSON: () => ({}),
  ...overrides,
});

export interface TestAuthValue {
  user: User | null;
  loading: boolean;
  signInFailed: boolean;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
}

export const testAuthValue = (
  options: Partial<Omit<TestAuthValue, "user">> & { user?: Partial<User> | null } = {}
): TestAuthValue => {
  const { user = null, ...rest } = options;
  return {
    user: user === null ? null : testUser(user),
    loading: false,
    signInFailed: false,
    signInWithGoogle: async () => {},
    signOut: async () => {},
    ...rest,
  };
};
