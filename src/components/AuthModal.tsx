import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { apiFetch, setAuthToken } from '../api/client';
import type { AuthUser } from '../types/app';

interface AuthModalProps {
  isOpen: boolean;
  initialMode?: 'login' | 'register' | 'admin';
  onClose: () => void;
  onAuthenticated: (user: AuthUser) => void;
}

const INDORE_LOCALITIES = [
  'Vijay Nagar',
  'Bhawarkuan',
  'Palasia',
  'Rau',
  'LIG Colony',
  'Geeta Bhawan',
  'Sudama Nagar',
];

const CUISINES = [
  'Maharashtra',
  'Bihar',
  'Gujarat',
  'Punjab',
  'Rajasthan',
  'South India',
  'Bengal',
];

export function AuthModal({
  isOpen,
  initialMode = 'login',
  onClose,
  onAuthenticated,
}: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register' | 'admin'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [locality, setLocality] = useState('Vijay Nagar');
  const [regRole, setRegRole] = useState<'customer' | 'chef'>('customer');
  const [hometown, setHometown] = useState('Pune');
  const [stateName, setStateName] = useState('Maharashtra');
  const [selectedCuisines, setSelectedCuisines] = useState<string[]>([
    'Maharashtra',
  ]);
  const [signatureDishes, setSignatureDishes] = useState('Puranpoli, Misal Pav');
  const [kitchenCapacity, setKitchenCapacity] = useState(30);
  const [fssaiNumber, setFssaiNumber] = useState('');

  const [requiresFirstRunAdminClaim, setRequiresFirstRunAdminClaim] =
    useState(false);
  const [adminEmail, setAdminEmail] = useState('admin@tasteofhome.in');
  const [adminPasscode, setAdminPasscode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setMode(initialMode);
    setError(null);
  }, [initialMode, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    apiFetch<{ adminConfigured: boolean; requiresFirstRunClaim: boolean }>(
      '/api/auth/admin/status',
    )
      .then((res) => setRequiresFirstRunAdminClaim(res.requiresFirstRunClaim))
      .catch(() => {});
  }, [isOpen]);

  if (!isOpen) return null;

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{ user: AuthUser; token: string }>(
        '/api/auth/login',
        {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        },
      );
      setAuthToken(res.token);
      onAuthenticated(res.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRegister(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{ user: AuthUser; token: string }>(
        '/api/auth/register',
        {
          method: 'POST',
          body: JSON.stringify({
            email,
            password,
            fullName,
            phone,
            locality,
            role: regRole,
            hometown,
            state: stateName,
            cuisineSpecialties: selectedCuisines,
            signatureDishes: signatureDishes
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
            kitchenCapacity: Number(kitchenCapacity),
            fssaiNumber,
          }),
        },
      );
      setAuthToken(res.token);
      onAuthenticated(res.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAdminSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const endpoint = requiresFirstRunAdminClaim
        ? '/api/auth/admin/claim'
        : '/api/auth/admin/login';
      const res = await apiFetch<{ user: AuthUser; token: string }>(endpoint, {
        method: 'POST',
        body: JSON.stringify({ email: adminEmail, passcode: adminPasscode }),
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin authentication failed');
    } finally {
      setSubmitting(false);
    }
  }

  function fillDemoCredentials(role: 'customer' | 'chef') {
    setMode('login');
    setError(null);
    if (role === 'customer') {
      setEmail('ananya.student@indore.in');
      setPassword('TasteCustomer#2026');
    } else {
      setEmail('sunita.joshi@toh.in');
      setPassword('TasteChef#2026');
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-lg rounded-xl bg-[#FAF7F2] border border-[#E5DDD0] p-6 shadow-xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#E5DDD0]">
          <div>
            <h2
              id="auth-modal-title"
              className="text-xl font-semibold text-[#1F1A17]"
            >
              Account & Role Access
            </h2>
            <p className="text-xs text-[#6E5644] mt-0.5">
              Indore Marketplace · Women Home Chef Network · MLOps Operations
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="p-2 rounded-lg text-[#6E5644] hover:bg-[#EFE7DA] transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#EFE7DA] rounded-lg mt-4">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`flex-1 py-2 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              mode === 'login'
                ? 'bg-white text-[#1F1A17] shadow-sm'
                : 'text-[#6E5644] hover:text-[#1F1A17]'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`flex-1 py-2 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              mode === 'register'
                ? 'bg-white text-[#1F1A17] shadow-sm'
                : 'text-[#6E5644] hover:text-[#1F1A17]'
            }`}
          >
            Register
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('admin');
              setError(null);
            }}
            className={`flex-1 py-2 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              mode === 'admin'
                ? 'bg-white text-[#1F1A17] shadow-sm'
                : 'text-[#6E5644] hover:text-[#1F1A17]'
            }`}
          >
            Admin Access
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-[#DC2626]/30 bg-[#FEE2E2] px-3.5 py-2.5 text-xs text-[#991B1B]"
          >
            {error}
          </div>
        )}

        {mode === 'login' && (
          <form onSubmit={handleLogin} className="mt-4 space-y-4">
            <div className="rounded-lg border border-[#E5DDD0] bg-[#F2ECE1] p-3">
              <div className="text-xs font-medium text-[#1F1A17] mb-2">
                Demonstration Accounts (Indore Seed)
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => fillDemoCredentials('customer')}
                  className="px-3 py-1.5 text-xs font-medium rounded-md bg-white border border-[#D8CEBE] text-[#1F1A17] hover:bg-[#FAF7F2] whitespace-nowrap"
                >
                  Fill Customer (Ananya)
                </button>
                <button
                  type="button"
                  onClick={() => fillDemoCredentials('chef')}
                  className="px-3 py-1.5 text-xs font-medium rounded-md bg-white border border-[#D8CEBE] text-[#1F1A17] hover:bg-[#FAF7F2] whitespace-nowrap"
                >
                  Fill Chef Partner (Sunita Tai)
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="login-email"
                className="block text-xs font-medium text-[#4A3B31] mb-1"
              >
                Email Address
              </label>
              <input
                id="login-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ananya.student@indore.in"
                className="w-full rounded-lg border border-[#D8CEBE] bg-white px-3 py-2 text-sm text-[#1F1A17]"
              />
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-xs font-medium text-[#4A3B31] mb-1"
              >
                Password
              </label>
              <input
                id="login-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full rounded-lg border border-[#D8CEBE] bg-white px-3 py-2 text-sm text-[#1F1A17]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-[#B84A2C] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#9E3C22] disabled:opacity-60 transition-colors"
            >
              {submitting ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        )}

        {mode === 'register' && (
          <form onSubmit={handleRegister} className="mt-4 space-y-3.5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setRegRole('customer')}
                className={`flex-1 py-2 px-3 rounded-lg border text-xs font-medium ${
                  regRole === 'customer'
                    ? 'border-[#B84A2C] bg-[#B84A2C]/10 text-[#B84A2C]'
                    : 'border-[#D8CEBE] bg-white text-[#4A3B31]'
                }`}
              >
                Customer / Student
              </button>
              <button
                type="button"
                onClick={() => setRegRole('chef')}
                className={`flex-1 py-2 px-3 rounded-lg border text-xs font-medium ${
                  regRole === 'chef'
                    ? 'border-[#1E4D3B] bg-[#1E4D3B]/10 text-[#1E4D3B]'
                    : 'border-[#D8CEBE] bg-white text-[#4A3B31]'
                }`}
              >
                Women Home Chef Partner
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="reg-name"
                  className="block text-xs font-medium text-[#4A3B31] mb-1"
                >
                  Full Name
                </label>
                <input
                  id="reg-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-lg border border-[#D8CEBE] bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label
                  htmlFor="reg-phone"
                  className="block text-xs font-medium text-[#4A3B31] mb-1"
                >
                  Phone
                </label>
                <input
                  id="reg-phone"
                  type="text"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91-98260..."
                  className="w-full rounded-lg border border-[#D8CEBE] bg-white px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="reg-email"
                  className="block text-xs font-medium text-[#4A3B31] mb-1"
                >
                  Email
                </label>
                <input
                  id="reg-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-[#D8CEBE] bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label
                  htmlFor="reg-locality"
                  className="block text-xs font-medium text-[#4A3B31] mb-1"
                >
                  Indore Locality
                </label>
                <select
                  id="reg-locality"
                  value={locality}
                  onChange={(e) => setLocality(e.target.value)}
                  className="w-full rounded-lg border border-[#D8CEBE] bg-white px-3 py-2 text-sm"
                >
                  {INDORE_LOCALITIES.map((loc) => (
                    <option key={loc} value={loc}>
                      {loc}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="reg-password"
                className="block text-xs font-medium text-[#4A3B31] mb-1"
              >
                Password (min 6 characters)
              </label>
              <input
                id="reg-password"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-[#D8CEBE] bg-white px-3 py-2 text-sm"
              />
            </div>

            {regRole === 'chef' && (
              <div className="space-y-3 pt-2 border-t border-[#E5DDD0]">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="chef-hometown"
                      className="block text-xs font-medium text-[#4A3B31] mb-1"
                    >
                      Hometown
                    </label>
                    <input
                      id="chef-hometown"
                      type="text"
                      value={hometown}
                      onChange={(e) => setHometown(e.target.value)}
                      className="w-full rounded-lg border border-[#D8CEBE] bg-white px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="chef-state"
                      className="block text-xs font-medium text-[#4A3B31] mb-1"
                    >
                      Home State
                    </label>
                    <input
                      id="chef-state"
                      type="text"
                      value={stateName}
                      onChange={(e) => setStateName(e.target.value)}
                      className="w-full rounded-lg border border-[#D8CEBE] bg-white px-3 py-2 text-sm"
                    />
                  </div>
                </div>
                <div>
                  <span className="block text-xs font-medium text-[#4A3B31] mb-1">
                    Cuisine Specialties
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {CUISINES.map((c) => {
                      const active = selectedCuisines.includes(c);
                      return (
                        <button
                          key={c}
                          type="button"
                          onClick={() =>
                            setSelectedCuisines((prev) =>
                              active
                                ? prev.filter((x) => x !== c)
                                : [...prev, c],
                            )
                          }
                          className={`px-2.5 py-1 text-xs rounded-md border ${
                            active
                              ? 'border-[#1E4D3B] bg-[#1E4D3B] text-white'
                              : 'border-[#D8CEBE] bg-white text-[#4A3B31]'
                          }`}
                        >
                          {c}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="chef-capacity"
                      className="block text-xs font-medium text-[#4A3B31] mb-1"
                    >
                      Daily Kitchen Capacity
                    </label>
                    <input
                      id="chef-capacity"
                      type="number"
                      min={5}
                      max={200}
                      value={kitchenCapacity}
                      onChange={(e) => setKitchenCapacity(Number(e.target.value))}
                      className="w-full rounded-lg border border-[#D8CEBE] bg-white px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="chef-fssai"
                      className="block text-xs font-medium text-[#4A3B31] mb-1"
                    >
                      FSSAI Registration
                    </label>
                    <input
                      id="chef-fssai"
                      type="text"
                      value={fssaiNumber}
                      onChange={(e) => setFssaiNumber(e.target.value)}
                      placeholder="FSSAI-MP-..."
                      className="w-full rounded-lg border border-[#D8CEBE] bg-white px-3 py-2 text-sm"
                    />
                  </div>
                </div>
                <div>
                  <label
                    htmlFor="chef-sig"
                    className="block text-xs font-medium text-[#4A3B31] mb-1"
                  >
                    Signature Dishes (comma-separated)
                  </label>
                  <input
                    id="chef-sig"
                    type="text"
                    value={signatureDishes}
                    onChange={(e) => setSignatureDishes(e.target.value)}
                    className="w-full rounded-lg border border-[#D8CEBE] bg-white px-3 py-2 text-sm"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-[#1E4D3B] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#163A2C] disabled:opacity-60 transition-colors"
            >
              {submitting
                ? 'Creating account...'
                : regRole === 'chef'
                  ? 'Submit Chef Partner Application'
                  : 'Create Customer Account'}
            </button>
          </form>
        )}

        {mode === 'admin' && (
          <form onSubmit={handleAdminSubmit} className="mt-4 space-y-4">
            <div className="rounded-lg border border-[#E5DDD0] bg-[#F2ECE1] p-3 text-xs text-[#4A3B31]">
              {requiresFirstRunAdminClaim
                ? 'First-run setup: Set your administrator passcode (8+ chars) to claim the Operations & ML Intelligence Center.'
                : 'Enter your administrator passcode to unlock Operations, Finance, Drift Analysis, Retraining, and Model Promotion controls.'}
            </div>

            <div>
              <label
                htmlFor="admin-email"
                className="block text-xs font-medium text-[#4A3B31] mb-1"
              >
                Admin Email
              </label>
              <input
                id="admin-email"
                type="email"
                required
                value={adminEmail}
                onChange={(e) => setAdminEmail(e.target.value)}
                className="w-full rounded-lg border border-[#D8CEBE] bg-white px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="admin-passcode"
                className="block text-xs font-medium text-[#4A3B31] mb-1"
              >
                {requiresFirstRunAdminClaim
                  ? 'Create Admin Passcode (min 8 chars)'
                  : 'Admin Passcode'}
              </label>
              <input
                id="admin-passcode"
                type="password"
                required
                minLength={requiresFirstRunAdminClaim ? 8 : 1}
                value={adminPasscode}
                onChange={(e) => setAdminPasscode(e.target.value)}
                className="w-full rounded-lg border border-[#D8CEBE] bg-white px-3 py-2 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-[#1F1A17] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#332B26] disabled:opacity-60 transition-colors"
            >
              {submitting
                ? 'Verifying...'
                : requiresFirstRunAdminClaim
                  ? 'Claim Admin Access'
                  : 'Unlock Admin Console'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
