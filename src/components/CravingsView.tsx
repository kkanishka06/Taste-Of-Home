import { useEffect, useState, type FormEvent } from 'react';
import { apiFetch } from '../api/client';
import type {
  AuthUser,
  ChefMatchOutput,
  CravingView,
} from '../types/app';

interface CravingsViewProps {
  currentUser: AuthUser | null;
  onRequireSignIn: () => void;
}

const CUISINES = [
  'Maharashtra',
  'Bihar',
  'Gujarat',
  'Punjab',
  'Rajasthan',
  'South India',
  'Bengal',
];

const LOCALITIES = [
  'Vijay Nagar',
  'Bhawarkuan',
  'Palasia',
  'Rau',
  'LIG Colony',
  'Geeta Bhawan',
  'Sudama Nagar',
];

export function CravingsView({
  currentUser,
  onRequireSignIn,
}: CravingsViewProps) {
  const [cravings, setCravings] = useState<CravingView[]>([]);
  const [matchedChefs, setMatchedChefs] = useState<ChefMatchOutput[]>([]);
  const [dishName, setDishName] = useState('');
  const [cuisine, setCuisine] = useState('Maharashtra');
  const [quantity, setQuantity] = useState(3);
  const [preferredDate, setPreferredDate] = useState('2026-12-15');
  const [mealSlot, setMealSlot] = useState<'breakfast' | 'lunch' | 'dinner'>(
    'lunch',
  );
  const [locality, setLocality] = useState('Vijay Nagar');
  const [instructions, setInstructions] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function loadCravings() {
    if (!currentUser || currentUser.role !== 'customer') {
      setCravings([]);
      return;
    }
    try {
      const res = await apiFetch<{ cravings: CravingView[] }>(
        '/api/customer/cravings',
      );
      setCravings(res.cravings);
    } catch {
      setCravings([]);
    }
  }

  useEffect(() => {
    loadCravings();
  }, [currentUser]);

  async function handleSubmitCraving(e: FormEvent) {
    e.preventDefault();
    if (!currentUser || currentUser.role !== 'customer') {
      onRequireSignIn();
      return;
    }
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await apiFetch<{
        craving: CravingView;
        matchedChefs: ChefMatchOutput[];
      }>('/api/customer/cravings', {
        method: 'POST',
        body: JSON.stringify({
          dishName,
          cuisine,
          quantity: Number(quantity),
          preferredDate,
          mealSlot,
          deliveryLocality: locality,
          specialInstructions: instructions,
        }),
      });
      setMatchedChefs(res.matchedChefs);
      setDishName('');
      setInstructions('');
      setStatusMsg(
        'Craving request posted and routed to eligible home chefs using transparent weighted scoring.',
      );
      await loadCravings();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Request failed');
    }
  }

  async function handleApproveProposal(cravingId: string, proposalId: string) {
    setErrorMsg(null);
    try {
      await apiFetch(`/api/customer/cravings/${cravingId}/approve`, {
        method: 'POST',
        body: JSON.stringify({ proposalId }),
      });
      setStatusMsg(
        'Proposal approved. You may now proceed with payment.',
      );
      await loadCravings();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Approval failed');
    }
  }

  async function handlePayCraving(cravingId: string) {
    setErrorMsg(null);
    try {
      await apiFetch(`/api/customer/cravings/${cravingId}/pay`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setStatusMsg('Payment completed and custom craving order confirmed.');
      await loadCravings();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Payment failed');
    }
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div>
        <p className="text-xs font-medium text-[#B84A2C]">
          Make My Craving · Deterministic Chef Matching
        </p>
        <h1 className="text-3xl font-semibold text-[#1F1A17] mt-1">
          Custom Home-Style Food Requests
        </h1>
        <p className="text-sm text-[#4A3B31] mt-1 max-w-2xl">
          Request any regional family dish. Chefs respond with price & prep
          time proposals — payment is strictly locked until you approve an
          actual chef proposal.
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
          onSubmit={handleSubmitCraving}
          className="lg:col-span-5 rounded-xl bg-white border border-[#E5DDD0] p-6 space-y-4 h-fit"
        >
          <h2 className="text-lg font-semibold text-[#1F1A17]">
            Request a Custom Dish
          </h2>

          <div>
            <label
              htmlFor="crv-dish"
              className="block text-xs font-medium text-[#4A3B31] mb-1"
            >
              Dish Name
            </label>
            <input
              id="crv-dish"
              type="text"
              required
              value={dishName}
              onChange={(e) => setDishName(e.target.value)}
              placeholder="e.g., Modak, Litti Chokha, Besan Chilla"
              className="w-full rounded-lg border border-[#D8CEBE] bg-[#FAF7F2] px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="crv-cuisine"
                className="block text-xs font-medium text-[#4A3B31] mb-1"
              >
                State / Cuisine
              </label>
              <select
                id="crv-cuisine"
                value={cuisine}
                onChange={(e) => setCuisine(e.target.value)}
                className="w-full rounded-lg border border-[#D8CEBE] bg-[#FAF7F2] px-3 py-2 text-sm"
              >
                {CUISINES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="crv-qty"
                className="block text-xs font-medium text-[#4A3B31] mb-1"
              >
                Quantity
              </label>
              <input
                id="crv-qty"
                type="number"
                min={1}
                max={30}
                value={quantity}
                onChange={(e) => setQuantity(Number(e.target.value))}
                className="w-full rounded-lg border border-[#D8CEBE] bg-[#FAF7F2] px-3 py-2 text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label
                htmlFor="crv-date"
                className="block text-xs font-medium text-[#4A3B31] mb-1"
              >
                Date
              </label>
              <input
                id="crv-date"
                type="date"
                value={preferredDate}
                onChange={(e) => setPreferredDate(e.target.value)}
                className="w-full rounded-lg border border-[#D8CEBE] bg-[#FAF7F2] px-2.5 py-2 text-xs"
              />
            </div>
            <div>
              <label
                htmlFor="crv-slot"
                className="block text-xs font-medium text-[#4A3B31] mb-1"
              >
                Slot
              </label>
              <select
                id="crv-slot"
                value={mealSlot}
                onChange={(e) =>
                  setMealSlot(
                    e.target.value as 'breakfast' | 'lunch' | 'dinner',
                  )
                }
                className="w-full rounded-lg border border-[#D8CEBE] bg-[#FAF7F2] px-2.5 py-2 text-xs"
              >
                <option value="breakfast">Breakfast</option>
                <option value="lunch">Lunch</option>
                <option value="dinner">Dinner</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="crv-loc"
                className="block text-xs font-medium text-[#4A3B31] mb-1"
              >
                Locality
              </label>
              <select
                id="crv-loc"
                value={locality}
                onChange={(e) => setLocality(e.target.value)}
                className="w-full rounded-lg border border-[#D8CEBE] bg-[#FAF7F2] px-2.5 py-2 text-xs"
              >
                {LOCALITIES.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="crv-notes"
              className="block text-xs font-medium text-[#4A3B31] mb-1"
            >
              Special Instructions (Spice / Jain / Ghee)
            </label>
            <textarea
              id="crv-notes"
              rows={2}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="No garlic, medium spice, packed separately..."
              className="w-full rounded-lg border border-[#D8CEBE] bg-[#FAF7F2] px-3 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            className="w-full rounded-lg bg-[#B84A2C] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#9E3C22]"
          >
            Submit Craving & Match Chefs
          </button>

          {matchedChefs.length > 0 && (
            <div className="pt-3 border-t border-[#E5DDD0] space-y-2">
              <div className="text-xs font-semibold text-[#1F1A17]">
                Smart Chef Matching Output (Deterministic Weighted Scoring)
              </div>
              {matchedChefs.slice(0, 4).map((m) => (
                <div
                  key={m.chefId}
                  className="flex items-center justify-between text-xs py-1.5 border-b border-[#F2ECE1]"
                >
                  <div>
                    <div className="font-medium text-[#1F1A17]">{m.fullName}</div>
                    <div className="text-[#6E5644]">
                      {m.locality} · {m.distanceKm} km
                      {!m.eligible && m.ineligibleReason
                        ? ` · Ineligible: ${m.ineligibleReason}`
                        : ''}
                    </div>
                  </div>
                  <span className="font-mono tabular-nums font-semibold text-[#1E4D3B]">
                    {m.eligible ? `${m.score}/100` : 'N/A'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </form>

        <div className="lg:col-span-7 space-y-4">
          <h2 className="text-lg font-semibold text-[#1F1A17]">
            Your Craving Requests & Chef Proposals
          </h2>

          {!currentUser || currentUser.role !== 'customer' ? (
            <div className="rounded-xl bg-[#F2ECE1] border border-[#E5DDD0] p-6">
              <p className="text-sm text-[#4A3B31]">
                Sign in as a customer to submit custom food requests, compare
                chef proposals, and complete payment after approval.
              </p>
              <button
                type="button"
                onClick={onRequireSignIn}
                className="mt-3 rounded-lg bg-[#1F1A17] px-4 py-2 text-xs font-semibold text-white"
              >
                Sign In as Customer
              </button>
            </div>
          ) : cravings.length === 0 ? (
            <div className="rounded-xl bg-white border border-[#E5DDD0] p-6 text-sm text-[#6E5644]">
              No custom requests submitted yet.
            </div>
          ) : (
            cravings.map((crv) => (
              <div
                key={crv.craving_id}
                className="rounded-xl bg-white border border-[#E5DDD0] p-5 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="text-xs text-[#6E5644]">
                      {crv.craving_id} · {crv.cuisine} · {crv.meal_slot} ·{' '}
                      {crv.preferred_date}
                    </div>
                    <h3 className="text-lg font-semibold text-[#1F1A17] mt-0.5">
                      {crv.dish_name} (Qty: {crv.quantity})
                    </h3>
                    {crv.special_instructions && (
                      <p className="text-xs text-[#4A3B31] mt-1">
                        Note: {crv.special_instructions}
                      </p>
                    )}
                  </div>
                  <div className="text-xs font-medium text-[#1E4D3B] capitalize">
                    {crv.status.replace(/_/g, ' ')} · Payment: {crv.payment_status}
                  </div>
                </div>

                {crv.proposals.length === 0 ? (
                  <p className="text-xs text-[#6E5644]">
                    Waiting for chef proposals...
                  </p>
                ) : (
                  <div className="space-y-2 pt-2 border-t border-[#F2ECE1]">
                    {crv.proposals.map((prop) => (
                      <div
                        key={prop.proposal_id}
                        className="rounded-lg bg-[#FAF7F2] border border-[#E5DDD0] p-3 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div>
                          <div className="text-xs font-semibold text-[#1F1A17]">
                            Chef {prop.chef_name} ({prop.chef_locality})
                          </div>
                          <div className="text-xs text-[#4A3B31] mt-0.5">
                            {prop.chef_note} · Prep {prop.prep_minutes} min
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-sm font-semibold tabular-nums">
                            ₹{prop.proposed_price_inr}
                          </span>
                          {crv.status === 'proposals_received' &&
                            prop.status === 'pending' && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleApproveProposal(
                                    crv.craving_id,
                                    prop.proposal_id,
                                  )
                                }
                                className="rounded-lg bg-[#1E4D3B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#163A2C]"
                              >
                                Approve Proposal
                              </button>
                            )}
                          {prop.status === 'approved' && (
                            <span className="text-xs font-semibold text-[#1E4D3B]">
                              Approved
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {crv.status === 'approved_pending_payment' &&
                  crv.payment_status !== 'paid' && (
                    <div className="pt-2 flex justify-end">
                      <button
                        type="button"
                        onClick={() => handlePayCraving(crv.craving_id)}
                        className="rounded-lg bg-[#B84A2C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#9E3C22]"
                      >
                        Complete Payment & Confirm Craving
                      </button>
                    </div>
                  )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
