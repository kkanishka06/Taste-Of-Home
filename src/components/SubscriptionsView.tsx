import { useEffect, useState, type FormEvent } from 'react';
import { apiFetch } from '../api/client';
import type { AuthUser, SubscriptionView } from '../types/app';

interface ChefSummary {
  chef_id: string;
  full_name: string;
  locality: string;
  cuisine_specialties: string[];
  available_slots: string[];
  remaining_capacity: number;
}

interface SubscriptionsViewProps {
  currentUser: AuthUser | null;
  onRequireSignIn: () => void;
}

export function SubscriptionsView({
  currentUser,
  onRequireSignIn,
}: SubscriptionsViewProps) {
  const [chefs, setChefs] = useState<ChefSummary[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionView[]>([]);
  const [chefId, setChefId] = useState('');
  const [planType, setPlanType] = useState<'single' | 'daily' | 'weekly' | 'monthly'>('weekly');
  const [dietary, setDietary] = useState<'veg' | 'jain' | 'standard'>('veg');
  const [selectedSlots, setSelectedSlots] = useState<Array<'breakfast' | 'lunch' | 'dinner'>>(['lunch', 'dinner']);
  const [skipDateInput, setSkipDateInput] = useState<Record<string, string>>({});
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function loadData() {
    try {
      const chefRes = await apiFetch<{ chefs: ChefSummary[] }>(
        '/api/marketplace/chefs',
      );
      setChefs(chefRes.chefs);
      if (!chefId && chefRes.chefs.length > 0) {
        setChefId(chefRes.chefs[0].chef_id);
      }
      if (currentUser && currentUser.role === 'customer') {
        const subRes = await apiFetch<{ subscriptions: SubscriptionView[] }>(
          '/api/customer/subscriptions',
        );
        setSubscriptions(subRes.subscriptions);
      } else {
        setSubscriptions([]);
      }
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    loadData();
  }, [currentUser]);

  async function handleSubscribe(e: FormEvent) {
    e.preventDefault();
    if (!currentUser || currentUser.role !== 'customer') {
      onRequireSignIn();
      return;
    }
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await apiFetch('/api/customer/subscriptions', {
        method: 'POST',
        body: JSON.stringify({
          chefId,
          planType,
          mealSlots: selectedSlots,
          dietaryPreference: dietary,
          startDate: new Date().toISOString().slice(0, 10),
          deliveryLocality: currentUser.locality,
        }),
      });
      setStatusMsg('Meal subscription activated successfully.');
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Subscription failed');
    }
  }

  async function handleAction(
    subId: string,
    action: 'pause' | 'resume' | 'skip_date',
  ) {
    setErrorMsg(null);
    try {
      await apiFetch(`/api/customer/subscriptions/${subId}/action`, {
        method: 'POST',
        body: JSON.stringify({
          action,
          skipDate: skipDateInput[subId] ?? new Date().toISOString().slice(0, 10),
        }),
      });
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Action failed');
    }
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div>
        <p className="text-xs font-medium text-[#B84A2C]">
          Daily · Weekly · Monthly Homestyle Tiffin Plans
        </p>
        <h1 className="text-3xl font-semibold text-[#1F1A17] mt-1">
          Daily Meal Subscriptions
        </h1>
        <p className="text-sm text-[#4A3B31] mt-1 max-w-2xl">
          Subscribe to verified home chefs with transparent slot capacity,
          Jain-friendly kitchen filters, and instant pause or meal-skipping rules.
        </p>
      </div>

      {statusMsg && (
        <div
          role="status"
          className="rounded-lg border border-[#1E4D3B]/30 bg-[#E6F1EC] px-4 py-3 text-sm text-[#1E4D3B]"
        >
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div
          role="alert"
          className="rounded-lg border border-[#DC2626]/30 bg-[#FEE2E2] px-4 py-3 text-sm text-[#991B1B]"
        >
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <form
          onSubmit={handleSubscribe}
          className="lg:col-span-5 rounded-xl bg-white border border-[#E5DDD0] p-6 space-y-4 h-fit"
        >
          <h2 className="text-lg font-semibold text-[#1F1A17]">
            Configure Meal Plan
          </h2>

          <div>
            <label
              htmlFor="sub-chef"
              className="block text-xs font-medium text-[#4A3B31] mb-1"
            >
              Verified Home Chef
            </label>
            <select
              id="sub-chef"
              value={chefId}
              onChange={(e) => setChefId(e.target.value)}
              className="w-full rounded-lg border border-[#D8CEBE] bg-[#FAF7F2] px-3 py-2 text-sm"
            >
              {chefs.map((c) => (
                <option key={c.chef_id} value={c.chef_id}>
                  {c.full_name} ({c.locality} · {c.remaining_capacity} slots open)
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="sub-plan"
                className="block text-xs font-medium text-[#4A3B31] mb-1"
              >
                Plan Cadence
              </label>
              <select
                id="sub-plan"
                value={planType}
                onChange={(e) =>
                  setPlanType(
                    e.target.value as 'single' | 'daily' | 'weekly' | 'monthly',
                  )
                }
                className="w-full rounded-lg border border-[#D8CEBE] bg-[#FAF7F2] px-3 py-2 text-sm"
              >
                <option value="single">Single Meal (₹115)</option>
                <option value="daily">Daily Meal (₹115/slot)</option>
                <option value="weekly">Weekly Plan (₹105/meal)</option>
                <option value="monthly">Monthly Plan (₹95/meal)</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="sub-diet"
                className="block text-xs font-medium text-[#4A3B31] mb-1"
              >
                Dietary Rule
              </label>
              <select
                id="sub-diet"
                value={dietary}
                onChange={(e) =>
                  setDietary(e.target.value as 'veg' | 'jain' | 'standard')
                }
                className="w-full rounded-lg border border-[#D8CEBE] bg-[#FAF7F2] px-3 py-2 text-sm"
              >
                <option value="veg">Pure Vegetarian</option>
                <option value="jain">Jain Meal (No Onion/Garlic)</option>
                <option value="standard">Standard Homestyle</option>
              </select>
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-[#4A3B31] mb-1.5">
              Meal Slots Included
            </span>
            <div className="flex gap-2">
              {(['breakfast', 'lunch', 'dinner'] as const).map((slot) => {
                const active = selectedSlots.includes(slot);
                return (
                  <button
                    key={slot}
                    type="button"
                    onClick={() =>
                      setSelectedSlots((prev) =>
                        active && prev.length > 1
                          ? prev.filter((x) => x !== slot)
                          : active
                            ? prev
                            : [...prev, slot],
                      )
                    }
                    className={`flex-1 py-2 px-3 text-xs font-medium rounded-lg border capitalize ${
                      active
                        ? 'border-[#1E4D3B] bg-[#1E4D3B] text-white'
                        : 'border-[#D8CEBE] bg-[#FAF7F2] text-[#4A3B31]'
                    }`}
                  >
                    {slot}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="submit"
            className="w-full rounded-lg bg-[#B84A2C] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#9E3C22]"
          >
            Activate Subscription
          </button>
        </form>

        <div className="lg:col-span-7 space-y-4">
          <h2 className="text-lg font-semibold text-[#1F1A17]">
            Active & Past Subscriptions
          </h2>
          {!currentUser || currentUser.role !== 'customer' ? (
            <div className="rounded-xl bg-[#F2ECE1] border border-[#E5DDD0] p-6">
              <p className="text-sm text-[#4A3B31]">
                Sign in with a customer account to view remaining meals, pause
                plans, or skip upcoming delivery dates.
              </p>
              <button
                type="button"
                onClick={onRequireSignIn}
                className="mt-3 rounded-lg bg-[#1F1A17] px-4 py-2 text-xs font-semibold text-white"
              >
                Sign In as Customer
              </button>
            </div>
          ) : subscriptions.length === 0 ? (
            <div className="rounded-xl bg-white border border-[#E5DDD0] p-6 text-sm text-[#6E5644]">
              No active subscriptions yet. Configure a plan on the left to start.
            </div>
          ) : (
            subscriptions.map((sub) => {
              const skipped = JSON.parse(sub.skipped_dates_json) as string[];
              const slots = JSON.parse(sub.meal_slots_json) as string[];
              return (
                <div
                  key={sub.sub_id}
                  className="rounded-xl bg-white border border-[#E5DDD0] p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="text-xs text-[#6E5644]">
                        {sub.sub_id} · {sub.plan_type.toUpperCase()} ·{' '}
                        {sub.dietary_preference.toUpperCase()}
                      </div>
                      <h3 className="text-lg font-semibold text-[#1F1A17] mt-0.5">
                        Chef {sub.chef_name} ({sub.chef_locality})
                      </h3>
                      <div className="text-xs text-[#4A3B31] mt-1">
                        Slots: {slots.join(', ')} · Valid {sub.start_date} to{' '}
                        {sub.end_date}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-semibold tabular-nums text-[#1E4D3B]">
                        {sub.remaining_meals} / {sub.total_meals} meals left
                      </div>
                      <div className="text-xs text-[#6E5644] capitalize">
                        Status: {sub.status} · Paid ₹{sub.price_paid_inr}
                      </div>
                    </div>
                  </div>

                  {skipped.length > 0 && (
                    <div className="text-xs text-[#6E5644]">
                      Skipped dates (extended validity): {skipped.join(', ')}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#F2ECE1]">
                    {sub.status === 'active' ? (
                      <button
                        type="button"
                        onClick={() => handleAction(sub.sub_id, 'pause')}
                        className="rounded-lg border border-[#D8CEBE] px-3 py-1.5 text-xs font-medium text-[#1F1A17] hover:bg-[#FAF7F2]"
                      >
                        Pause Plan
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleAction(sub.sub_id, 'resume')}
                        className="rounded-lg bg-[#1E4D3B] px-3 py-1.5 text-xs font-medium text-white"
                      >
                        Resume Plan
                      </button>
                    )}

                    <input
                      type="date"
                      aria-label="Date to skip"
                      value={
                        skipDateInput[sub.sub_id] ??
                        new Date().toISOString().slice(0, 10)
                      }
                      onChange={(e) =>
                        setSkipDateInput((p) => ({
                          ...p,
                          [sub.sub_id]: e.target.value,
                        }))
                      }
                      className="rounded-lg border border-[#D8CEBE] bg-[#FAF7F2] px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => handleAction(sub.sub_id, 'skip_date')}
                      className="rounded-lg border border-[#D8CEBE] px-3 py-1.5 text-xs font-medium text-[#1F1A17] hover:bg-[#FAF7F2]"
                    >
                      Skip Meal Date
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
