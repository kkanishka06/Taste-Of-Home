import { useEffect, useState, type FormEvent } from 'react';
import { apiFetch } from '../api/client';
import { DishImage } from './DishImage';
import type { AuthUser, DemandPredictionResponse } from '../types/app';

interface ChefPortalViewProps {
  currentUser: AuthUser | null;
  onRequireSignIn: () => void;
}

interface ChefDashboardPayload {
  chef: {
    chef_id: string;
    full_name: string;
    locality: string;
    hometown: string;
    state: string;
    verification_status: 'pending' | 'verified' | 'rejected';
    verification_notes: string;
    kitchen_capacity: number;
    remaining_capacity: number;
    is_active: boolean;
    completed_orders_count: number;
    total_earnings_inr: number;
    avg_rating: number | null;
    review_count: number;
  };
  menu: Array<{
    dish_id: string;
    dish_name: string;
    cuisine: string;
    dish_category: string;
    price_inr: number;
    prep_minutes: number;
    is_available: number;
    image_url: string;
  }>;
  orders: Array<{
    order_id: string;
    dish_name: string;
    meal_slot: string;
    order_date: string;
    quantity: number;
    chef_payout_inr: number;
    order_status: string;
    delivery_locality: string;
  }>;
  reviews: Array<{
    review_id: string;
    customer_name: string;
    rating: number;
    comment: string;
  }>;
  openCravings: Array<{
    craving_id: string;
    dish_name: string;
    cuisine: string;
    quantity: number;
    preferred_date: string;
    meal_slot: string;
    delivery_locality: string;
    my_proposal_id: string | null;
  }>;
}

export function ChefPortalView({
  currentUser,
  onRequireSignIn,
}: ChefPortalViewProps) {
  const [data, setData] = useState<ChefDashboardPayload | null>(null);
  const [capacityInput, setCapacityInput] = useState(30);
  const [newDishName, setNewDishName] = useState('');
  const [newDishPrice, setNewDishPrice] = useState(120);
  const [newDishCuisine, setNewDishCuisine] = useState('Maharashtra');
  const [proposalPrice, setProposalPrice] = useState<Record<string, number>>({});
  const [proposalNote, setProposalNote] = useState<Record<string, string>>({});

  // Live ML Demand Forecast & Food Waste Reduction Planner
  const [forecastDishId, setForecastDishId] = useState('MH_PURANPOLI');
  const [forecastSlot, setForecastSlot] = useState<
    'breakfast' | 'lunch' | 'dinner'
  >('lunch');
  const [forecastConfirmed, setForecastConfirmed] = useState(10);
  const [forecastFestival, setForecastFestival] = useState(false);
  const [forecastOutput, setForecastOutput] =
    useState<DemandPredictionResponse | null>(null);

  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function loadDashboard() {
    if (!currentUser || currentUser.role !== 'chef') {
      setData(null);
      return;
    }
    try {
      const res = await apiFetch<ChefDashboardPayload>('/api/chef/dashboard');
      setData(res);
      setCapacityInput(res.chef.remaining_capacity);
      if (res.menu.length > 0 && !res.menu.some((m) => m.dish_id === forecastDishId)) {
        setForecastDishId(res.menu[0].dish_id);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to load chef portal',
      );
    }
  }

  useEffect(() => {
    loadDashboard();
  }, [currentUser]);

  async function handleAvailabilitySave(isActiveOverride?: boolean) {
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await apiFetch('/api/chef/availability', {
        method: 'PATCH',
        body: JSON.stringify({
          isActive:
            typeof isActiveOverride === 'boolean'
              ? isActiveOverride
              : data?.chef.is_active,
          remainingCapacity: Number(capacityInput),
        }),
      });
      setStatusMsg('Kitchen availability and capacity updated.');
      await loadDashboard();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Update failed');
    }
  }

  async function handleOrderAction(
    orderId: string,
    status: 'accepted' | 'preparing' | 'delivered' | 'rejected',
  ) {
    setErrorMsg(null);
    try {
      await apiFetch(`/api/chef/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await loadDashboard();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Order update failed');
    }
  }

  async function handleAddDish(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    try {
      await apiFetch('/api/chef/dishes', {
        method: 'POST',
        body: JSON.stringify({
          dishName: newDishName,
          cuisine: newDishCuisine,
          dishCategory: 'thali_meal',
          description: 'Freshly prepared homestyle dish.',
          portionSize: '1 Full Meal',
          priceInr: Number(newDishPrice),
          prepMinutes: 35,
          supportedSlots: ['lunch', 'dinner'],
          isJainSupported: false,
        }),
      });
      setNewDishName('');
      setStatusMsg('New dish added to your active menu.');
      await loadDashboard();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not add dish');
    }
  }

  async function handleSendProposal(cravingId: string, reject = false) {
    setErrorMsg(null);
    try {
      await apiFetch(`/api/chef/cravings/${cravingId}/propose`, {
        method: 'POST',
        body: JSON.stringify({
          proposedPriceInr: proposalPrice[cravingId] ?? 320,
          prepMinutes: 45,
          chefNote:
            proposalNote[cravingId] ??
            'Fresh home kitchen preparation with pure ingredients.',
          reject,
        }),
      });
      setStatusMsg(
        reject ? 'Craving declined.' : 'Proposal sent to customer.',
      );
      await loadDashboard();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Proposal failed');
    }
  }

  async function runDemandForecast() {
    setErrorMsg(null);
    try {
      const pred = await apiFetch<DemandPredictionResponse>('/api/ml/predict', {
        method: 'POST',
        body: JSON.stringify({
          order_date: new Date().toISOString().slice(0, 10),
          dish_id: forecastDishId,
          meal_slot: forecastSlot,
          is_festival: forecastFestival ? 1 : 0,
          chef_capacity: data?.chef.kitchen_capacity ?? 40,
          confirmed_orders: Number(forecastConfirmed),
        }),
      });
      setForecastOutput(pred);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Forecast failed');
    }
  }

  if (!currentUser || currentUser.role !== 'chef') {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="rounded-2xl bg-[#F2ECE1] border border-[#E5DDD0] p-8 max-w-2xl">
          <p className="text-xs font-medium text-[#1E4D3B]">
            Women Home Chef Partner Network
          </p>
          <h1 className="text-3xl font-semibold text-[#1F1A17] mt-1">
            Independent Home Chef Portal
          </h1>
          <p className="text-sm text-[#4A3B31] mt-2 leading-relaxed">
            Manage your kitchen availability, regional menu, incoming orders,
            Make My Craving quotes, verified earnings, and ML-powered Food Waste
            Reduction prep guidance.
          </p>
          <button
            type="button"
            onClick={onRequireSignIn}
            className="mt-5 rounded-lg bg-[#1E4D3B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#163A2C]"
          >
            Sign In or Apply as Home Chef
          </button>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 text-sm text-[#6E5644]">
        Loading chef portal...
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#E5DDD0]">
        <div>
          <div className="text-xs text-[#6E5644]">
            {data.chef.chef_id} · {data.chef.hometown}, {data.chef.state} ·
            Indore ({data.chef.locality})
          </div>
          <h1 className="text-3xl font-semibold text-[#1F1A17] mt-0.5">
            Chef {data.chef.full_name}
          </h1>
          <div className="text-xs text-[#4A3B31] mt-1">
            Verification:{' '}
            <strong className="uppercase">{data.chef.verification_status}</strong>{' '}
            — {data.chef.verification_notes}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => handleAvailabilitySave(!data.chef.is_active)}
            className={`rounded-lg px-4 py-2 text-xs font-semibold text-white ${
              data.chef.is_active ? 'bg-[#1E4D3B]' : 'bg-[#6E5644]'
            }`}
          >
            {data.chef.is_active ? 'Kitchen Open' : 'Kitchen Paused'}
          </button>
        </div>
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

      {/* Real SQL-computed metrics (no fabricated ratings or payouts) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl bg-white border border-[#E5DDD0] p-4">
          <div className="text-xs text-[#6E5644]">Completed Orders</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums">
            {data.chef.completed_orders_count}
          </div>
        </div>
        <div className="rounded-xl bg-white border border-[#E5DDD0] p-4">
          <div className="text-xs text-[#6E5644]">Net Chef Earnings</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums text-[#1E4D3B]">
            ₹{data.chef.total_earnings_inr}
          </div>
        </div>
        <div className="rounded-xl bg-white border border-[#E5DDD0] p-4">
          <div className="text-xs text-[#6E5644]">Verified Rating</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums">
            {data.chef.review_count > 0 && data.chef.avg_rating !== null
              ? `${data.chef.avg_rating}/5`
              : 'No reviews yet'}
          </div>
        </div>
        <div className="rounded-xl bg-white border border-[#E5DDD0] p-4">
          <div className="text-xs text-[#6E5644]">Remaining Capacity</div>
          <div className="mt-2 flex items-center gap-2">
            <input
              type="number"
              aria-label="Remaining daily kitchen capacity"
              min={0}
              max={data.chef.kitchen_capacity}
              value={capacityInput}
              onChange={(e) => setCapacityInput(Number(e.target.value))}
              className="w-20 rounded-lg border border-[#D8CEBE] bg-[#FAF7F2] px-2.5 py-1 text-sm tabular-nums"
            />
            <button
              type="button"
              onClick={() => handleAvailabilitySave()}
              className="rounded-lg bg-[#1F1A17] px-3 py-1.5 text-xs font-medium text-white"
            >
              Save
            </button>
          </div>
        </div>
      </div>

      {/* ML Demand Forecast & Food Waste Reduction Planner */}
      <section className="rounded-xl bg-[#F2ECE1] border border-[#E5DDD0] p-6 space-y-4">
        <div>
          <div className="text-xs font-medium text-[#1E4D3B]">
            Taste Intelligence Engine · Food Waste Reduction Planner
          </div>
          <h2 className="text-xl font-semibold text-[#1F1A17] mt-0.5">
            Predict Slot Demand & Recommended Prep Quantity
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <div>
            <label
              htmlFor="fc-dish"
              className="block text-xs font-medium text-[#4A3B31] mb-1"
            >
              Dish
            </label>
            <select
              id="fc-dish"
              value={forecastDishId}
              onChange={(e) => setForecastDishId(e.target.value)}
              className="w-full rounded-lg border border-[#D8CEBE] bg-white px-3 py-2 text-xs"
            >
              {data.menu.map((m) => (
                <option key={m.dish_id} value={m.dish_id}>
                  {m.dish_name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor="fc-slot"
              className="block text-xs font-medium text-[#4A3B31] mb-1"
            >
              Meal Slot
            </label>
            <select
              id="fc-slot"
              value={forecastSlot}
              onChange={(e) =>
                setForecastSlot(
                  e.target.value as 'breakfast' | 'lunch' | 'dinner',
                )
              }
              className="w-full rounded-lg border border-[#D8CEBE] bg-white px-3 py-2 text-xs"
            >
              <option value="breakfast">Breakfast</option>
              <option value="lunch">Lunch</option>
              <option value="dinner">Dinner</option>
            </select>
          </div>
          <div>
            <label
              htmlFor="fc-confirmed"
              className="block text-xs font-medium text-[#4A3B31] mb-1"
            >
              Confirmed Orders
            </label>
            <input
              id="fc-confirmed"
              type="number"
              min={0}
              max={100}
              value={forecastConfirmed}
              onChange={(e) => setForecastConfirmed(Number(e.target.value))}
              className="w-full rounded-lg border border-[#D8CEBE] bg-white px-3 py-2 text-xs tabular-nums"
            />
          </div>
          <label className="flex items-center gap-2 rounded-lg border border-[#D8CEBE] bg-white px-3 py-2 text-xs">
            <input
              type="checkbox"
              checked={forecastFestival}
              onChange={(e) => setForecastFestival(e.target.checked)}
            />
            <span>Festival Day</span>
          </label>
          <button
            type="button"
            onClick={runDemandForecast}
            className="rounded-lg bg-[#1E4D3B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#163A2C]"
          >
            Run ML Forecast
          </button>
        </div>

        {forecastOutput && (
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 pt-2">
            <div className="rounded-lg bg-white border border-[#E5DDD0] p-3">
              <div className="text-xs text-[#6E5644]">Predicted Demand</div>
              <div className="text-lg font-semibold tabular-nums mt-0.5">
                {forecastOutput.predicted_quantity} units
              </div>
              <div className="text-xs text-[#6E5644] capitalize">
                Tier: {forecastOutput.demand_category}
              </div>
            </div>
            <div className="rounded-lg bg-white border border-[#E5DDD0] p-3">
              <div className="text-xs text-[#6E5644]">90% Interval</div>
              <div className="text-lg font-semibold font-mono tabular-nums mt-0.5">
                {forecastOutput.prediction_interval.lower}–
                {forecastOutput.prediction_interval.upper}
              </div>
              <div className="text-xs text-[#6E5644]">Empirical range</div>
            </div>
            <div className="rounded-lg bg-white border border-[#E5DDD0] p-3">
              <div className="text-xs text-[#6E5644]">Recommended Prep</div>
              <div className="text-lg font-semibold tabular-nums text-[#1E4D3B] mt-0.5">
                {forecastOutput.recommended_prep_quantity} units
              </div>
              <div className="text-xs text-[#6E5644]">
                Confirmed: {forecastOutput.confirmed_orders}
              </div>
            </div>
            <div className="rounded-lg bg-white border border-[#E5DDD0] p-3">
              <div className="text-xs text-[#6E5644]">Overproduction Risk</div>
              <div className="text-lg font-semibold capitalize mt-0.5">
                {forecastOutput.overproduction_risk}
              </div>
              <div className="text-xs text-[#6E5644] tabular-nums">
                Est. excess: {forecastOutput.potential_excess_units}
              </div>
            </div>
            <div className="rounded-lg bg-white border border-[#E5DDD0] p-3">
              <div className="text-xs text-[#6E5644]">Serving Model</div>
              <div className="text-sm font-mono tabular-nums mt-1">
                v{forecastOutput.served_by_version_number}
              </div>
              <div className="text-xs text-[#6E5644] font-mono tabular-nums">
                {forecastOutput.latency_ms} ms
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Incoming Orders + Cravings + Menu Management */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-xl bg-white border border-[#E5DDD0] p-5 space-y-3">
          <h2 className="text-lg font-semibold text-[#1F1A17]">
            Kitchen Orders ({data.orders.length})
          </h2>
          {data.orders.length === 0 ? (
            <p className="text-xs text-[#6E5644]">No orders received yet.</p>
          ) : (
            <div className="space-y-2.5">
              {data.orders.map((o) => (
                <div
                  key={o.order_id}
                  className="rounded-lg bg-[#FAF7F2] border border-[#E5DDD0] p-3.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-xs font-mono text-[#6E5644]">
                      {o.order_id} · {o.meal_slot} · {o.delivery_locality}
                    </div>
                    <div className="text-sm font-semibold text-[#1F1A17]">
                      {o.dish_name} × {o.quantity}
                    </div>
                    <div className="text-xs text-[#1E4D3B] tabular-nums">
                      Payout: ₹{o.chef_payout_inr} · Status: {o.order_status}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {o.order_status === 'placed' && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleOrderAction(o.order_id, 'accepted')}
                          className="rounded bg-[#1E4D3B] px-2.5 py-1 text-xs font-medium text-white"
                        >
                          Accept
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOrderAction(o.order_id, 'rejected')}
                          className="rounded border border-[#DC2626] px-2.5 py-1 text-xs font-medium text-[#DC2626]"
                        >
                          Reject
                        </button>
                      </>
                    )}
                    {o.order_status === 'accepted' && (
                      <button
                        type="button"
                        onClick={() => handleOrderAction(o.order_id, 'preparing')}
                        className="rounded bg-[#B84A2C] px-2.5 py-1 text-xs font-medium text-white"
                      >
                        Start Preparing
                      </button>
                    )}
                    {o.order_status === 'preparing' && (
                      <button
                        type="button"
                        onClick={() => handleOrderAction(o.order_id, 'delivered')}
                        className="rounded bg-[#1F1A17] px-2.5 py-1 text-xs font-medium text-white"
                      >
                        Mark Delivered
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-xl bg-white border border-[#E5DDD0] p-5 space-y-3">
            <h2 className="text-lg font-semibold text-[#1F1A17]">
              Open Make My Craving Requests
            </h2>
            {data.openCravings.length === 0 ? (
              <p className="text-xs text-[#6E5644]">
                No open custom requests right now.
              </p>
            ) : (
              data.openCravings.map((c) => (
                <div
                  key={c.craving_id}
                  className="rounded-lg bg-[#FAF7F2] border border-[#E5DDD0] p-3 space-y-2"
                >
                  <div className="text-xs font-semibold text-[#1F1A17]">
                    {c.dish_name} ({c.cuisine}) × {c.quantity}
                  </div>
                  <div className="text-xs text-[#6E5644]">
                    {c.delivery_locality} · {c.preferred_date} · {c.meal_slot}
                  </div>
                  {c.my_proposal_id ? (
                    <div className="text-xs font-medium text-[#1E4D3B]">
                      Proposal submitted ({c.my_proposal_id})
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <input
                        type="number"
                        aria-label={`Price quote for ${c.dish_name}`}
                        placeholder="Price ₹"
                        value={proposalPrice[c.craving_id] ?? 320}
                        onChange={(e) =>
                          setProposalPrice((p) => ({
                            ...p,
                            [c.craving_id]: Number(e.target.value),
                          }))
                        }
                        className="w-24 rounded border border-[#D8CEBE] bg-white px-2 py-1 text-xs tabular-nums"
                      />
                      <input
                        type="text"
                        aria-label={`Chef note for ${c.dish_name}`}
                        placeholder="Prep note..."
                        value={proposalNote[c.craving_id] ?? ''}
                        onChange={(e) =>
                          setProposalNote((p) => ({
                            ...p,
                            [c.craving_id]: e.target.value,
                          }))
                        }
                        className="flex-1 rounded border border-[#D8CEBE] bg-white px-2 py-1 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => handleSendProposal(c.craving_id, false)}
                        className="rounded bg-[#1E4D3B] px-3 py-1 text-xs font-medium text-white"
                      >
                        Propose
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSendProposal(c.craving_id, true)}
                        className="rounded border border-[#D8CEBE] px-2.5 py-1 text-xs text-[#6E5644]"
                      >
                        Decline
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          <form
            onSubmit={handleAddDish}
            className="rounded-xl bg-white border border-[#E5DDD0] p-5 space-y-3"
          >
            <h2 className="text-lg font-semibold text-[#1F1A17]">
              Add Dish to Menu
            </h2>
            <input
              type="text"
              required
              aria-label="New dish name"
              value={newDishName}
              onChange={(e) => setNewDishName(e.target.value)}
              placeholder="Dish name"
              className="w-full rounded-lg border border-[#D8CEBE] bg-[#FAF7F2] px-3 py-2 text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                aria-label="Dish cuisine"
                value={newDishCuisine}
                onChange={(e) => setNewDishCuisine(e.target.value)}
                className="rounded-lg border border-[#D8CEBE] bg-[#FAF7F2] px-3 py-2 text-xs"
              >
                <option value="Maharashtra">Maharashtra</option>
                <option value="Bihar">Bihar</option>
                <option value="Gujarat">Gujarat</option>
                <option value="Punjab">Punjab</option>
                <option value="Rajasthan">Rajasthan</option>
                <option value="South India">South India</option>
                <option value="Bengal">Bengal</option>
              </select>
              <input
                type="number"
                aria-label="Dish price INR"
                min={30}
                value={newDishPrice}
                onChange={(e) => setNewDishPrice(Number(e.target.value))}
                className="rounded-lg border border-[#D8CEBE] bg-[#FAF7F2] px-3 py-2 text-xs tabular-nums"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-lg bg-[#B84A2C] px-4 py-2 text-xs font-semibold text-white"
            >
              Add Menu Item
            </button>
          </form>

          <div className="rounded-xl bg-white border border-[#E5DDD0] p-5 space-y-3">
            <h2 className="text-lg font-semibold text-[#1F1A17]">
              Your Active Menu ({data.menu.length})
            </h2>
            {data.menu.length === 0 ? (
              <p className="text-xs text-[#6E5644]">No dishes listed yet.</p>
            ) : (
              <div className="space-y-2.5">
                {data.menu.map((item) => (
                  <div
                    key={item.dish_id}
                    className="flex items-center gap-3 rounded-lg bg-[#FAF7F2] border border-[#E5DDD0] p-2.5"
                  >
                    <div className="w-16 h-12 rounded-md overflow-hidden bg-[#EDE4D5] shrink-0">
                      <DishImage
                        src={item.image_url}
                        alt={item.dish_name}
                        className="w-full h-full"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-[#1F1A17] truncate">
                        {item.dish_name}
                      </div>
                      <div className="text-[11px] text-[#6E5644] tabular-nums">
                        {item.cuisine} · ₹{item.price_inr} · {item.prep_minutes} min
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
