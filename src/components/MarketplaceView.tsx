import { useEffect, useState } from 'react';
import {
  Search,
  ShoppingBag,
  Sparkles,
  Users,
  Gift,
  Star,
  X,
  ArrowRight,
} from 'lucide-react';
import { apiFetch } from '../api/client';
import { DishImage } from './DishImage';
import type {
  AuthUser,
  DishItem,
  DishReview,
  FestivalBoxView,
  GroupOrderView,
  RecommendationItem,
} from '../types/app';

interface MarketplaceViewProps {
  currentUser: AuthUser | null;
  onRequireSignIn: () => void;
  onNavigateTab: (tab: 'subscriptions' | 'cravings' | 'chef') => void;
}

const CUISINE_FILTERS = [
  'All',
  'Maharashtra',
  'Bihar',
  'Gujarat',
  'Punjab',
  'Rajasthan',
  'South India',
  'Bengal',
];

const LOCALITIES = [
  'All',
  'Vijay Nagar',
  'Bhawarkuan',
  'Palasia',
  'LIG Colony',
  'Sudama Nagar',
];

export function MarketplaceView({
  currentUser,
  onRequireSignIn,
  onNavigateTab,
}: MarketplaceViewProps) {
  const [subView, setSubView] = useState<'dishes' | 'groups' | 'festive'>(
    'dishes',
  );
  const [dishes, setDishes] = useState<DishItem[]>([]);
  const [groups, setGroups] = useState<GroupOrderView[]>([]);
  const [boxes, setBoxes] = useState<FestivalBoxView[]>([]);
  const [recommendations, setRecommendations] = useState<RecommendationItem[]>(
    [],
  );
  const [loading, setLoading] = useState(true);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Filters
  const [cuisineFilter, setCuisineFilter] = useState('All');
  const [slotFilter, setSlotFilter] = useState('all');
  const [localityFilter, setLocalityFilter] = useState('All');
  const [jainOnly, setJainOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [budgetMax, setBudgetMax] = useState(160);

  // Dish Detail Modal + Checkout
  const [selectedDish, setSelectedDish] = useState<DishItem | null>(null);
  const [dishReviews, setDishReviews] = useState<DishReview[]>([]);
  const [orderQty, setOrderQty] = useState(1);
  const [orderSlot, setOrderSlot] = useState<'breakfast' | 'lunch' | 'dinner'>(
    'lunch',
  );
  const [orderLocality, setOrderLocality] = useState('Vijay Nagar');
  const [simulateFail, setSimulateFail] = useState(false);
  const [customerOrders, setCustomerOrders] = useState<
    Array<{
      order_id: string;
      dish_name: string;
      quantity: number;
      gross_amount_inr: number;
      order_status: string;
      payment_status: string;
      meal_slot: string;
    }>
  >([]);

  // Hostel group join / create
  const [newGroupHostel, setNewGroupHostel] = useState('');
  const [newGroupLocality, setNewGroupLocality] = useState('Bhawarkuan');
  const [newGroupSlot, setNewGroupSlot] = useState<'lunch' | 'dinner'>('dinner');
  const [joinDishByGroup, setJoinDishByGroup] = useState<Record<string, string>>(
    {},
  );
  const [joinQtyByGroup, setJoinQtyByGroup] = useState<Record<string, number>>(
    {},
  );

  async function loadCatalog() {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (cuisineFilter !== 'All') params.set('cuisine', cuisineFilter);
      if (slotFilter !== 'all') params.set('mealSlot', slotFilter);
      if (localityFilter !== 'All') params.set('locality', localityFilter);
      if (jainOnly) params.set('jainOnly', 'true');
      if (searchQuery.trim()) params.set('search', searchQuery.trim());

      const [dishRes, grpRes, boxRes] = await Promise.all([
        apiFetch<{ dishes: DishItem[] }>(
          `/api/marketplace/dishes?${params.toString()}`,
        ),
        apiFetch<{ groups: GroupOrderView[] }>('/api/marketplace/groups'),
        apiFetch<{ boxes: FestivalBoxView[] }>(
          '/api/marketplace/festival-boxes',
        ),
      ]);
      setDishes(dishRes.dishes);
      setGroups(grpRes.groups);
      setBoxes(boxRes.boxes);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to load catalog',
      );
    } finally {
      setLoading(false);
    }
  }

  async function loadRecommendations() {
    try {
      const recRes = await apiFetch<{ recommendations: RecommendationItem[] }>(
        '/api/ml/recommend',
        {
          method: 'POST',
          body: JSON.stringify({
            preferredCuisines:
              cuisineFilter !== 'All' ? [cuisineFilter] : ['Maharashtra', 'Bihar'],
            jainOnly,
            maxPriceInr: budgetMax,
            mealSlot: slotFilter !== 'all' ? slotFilter : undefined,
            topK: 3,
          }),
        },
      );
      setRecommendations(recRes.recommendations);
    } catch {
      // ignore non-critical recommendation refresh
    }
  }

  async function loadMyOrders() {
    if (!currentUser || currentUser.role !== 'customer') {
      setCustomerOrders([]);
      return;
    }
    try {
      const res = await apiFetch<{
        orders: Array<{
          order_id: string;
          dish_name: string;
          quantity: number;
          gross_amount_inr: number;
          order_status: string;
          payment_status: string;
          meal_slot: string;
        }>;
      }>('/api/customer/orders');
      setCustomerOrders(res.orders);
    } catch {
      setCustomerOrders([]);
    }
  }

  useEffect(() => {
    loadCatalog();
    loadRecommendations();
  }, [cuisineFilter, slotFilter, localityFilter, jainOnly, searchQuery, budgetMax]);

  useEffect(() => {
    loadMyOrders();
  }, [currentUser]);

  async function openDishDetail(dish: DishItem) {
    setSelectedDish(dish);
    setOrderSlot(dish.supported_slots[0] ?? 'lunch');
    setOrderQty(1);
    setSimulateFail(false);
    setErrorMessage(null);
    try {
      const detail = await apiFetch<{ dish: DishItem; reviews: DishReview[] }>(
        `/api/marketplace/dishes/${dish.dish_id}`,
      );
      setDishReviews(detail.reviews);
    } catch {
      setDishReviews([]);
    }
  }

  async function handlePlaceOrder() {
    if (!selectedDish) return;
    if (!currentUser || currentUser.role !== 'customer') {
      onRequireSignIn();
      return;
    }
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await apiFetch<{
        order: { order_id: string; gross_amount_inr: number; dish_name: string };
      }>('/api/customer/orders', {
        method: 'POST',
        body: JSON.stringify({
          dishId: selectedDish.dish_id,
          mealSlot: orderSlot,
          orderDate: new Date().toISOString().slice(0, 10),
          quantity: orderQty,
          deliveryLocality: orderLocality,
          simulatePaymentFailure: simulateFail,
        }),
      });
      setStatusMessage(
        `Order ${res.order.order_id} confirmed for ${res.order.dish_name} (₹${res.order.gross_amount_inr}).`,
      );
      setSelectedDish(null);
      await Promise.all([loadCatalog(), loadMyOrders()]);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Order placement failed',
      );
    }
  }

  async function handleJoinGroup(groupId: string) {
    if (!currentUser || currentUser.role !== 'customer') {
      onRequireSignIn();
      return;
    }
    setErrorMessage(null);
    setStatusMessage(null);
    const dishId = joinDishByGroup[groupId] ?? dishes[0]?.dish_id;
    const qty = joinQtyByGroup[groupId] ?? 1;
    if (!dishId) return;
    try {
      await apiFetch(`/api/customer/groups/${groupId}/join`, {
        method: 'POST',
        body: JSON.stringify({ dishId, quantity: qty }),
      });
      setStatusMessage(`Added ${qty} meal(s) to Hostel Group ${groupId}.`);
      await loadCatalog();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not join group');
    }
  }

  async function handleCreateGroup(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUser || currentUser.role !== 'customer') {
      onRequireSignIn();
      return;
    }
    setErrorMessage(null);
    try {
      await apiFetch('/api/customer/groups', {
        method: 'POST',
        body: JSON.stringify({
          hostelName: newGroupHostel,
          locality: newGroupLocality,
          mealSlot: newGroupSlot,
          orderDate: new Date().toISOString().slice(0, 10),
          joinDeadline: `${new Date().toISOString().slice(0, 10)}T18:00:00`,
        }),
      });
      setNewGroupHostel('');
      setStatusMessage('Created new hostel group drop-off order.');
      await loadCatalog();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Group creation failed');
    }
  }

  async function handlePreorderBox(boxId: string) {
    if (!currentUser || currentUser.role !== 'customer') {
      onRequireSignIn();
      return;
    }
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await apiFetch<{
        order: { box_order_id: string; total_inr: number };
      }>(`/api/customer/festival-boxes/${boxId}/preorder`, {
        method: 'POST',
        body: JSON.stringify({ quantity: 1 }),
      });
      setStatusMessage(
        `Festival pre-order ${res.order.box_order_id} confirmed (₹${res.order.total_inr}).`,
      );
      await loadCatalog();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Pre-order failed');
    }
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-10">
      {/* Storefront Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-between rounded-2xl bg-[#F2ECE1] border border-[#E5DDD0] p-8 sm:p-10">
          <div>
            <p className="text-xs font-medium tracking-wide text-[#B84A2C] mb-3">
              Indore, Madhya Pradesh · Ghar Se Door, Ghar Jaisa Swaad
            </p>
            <h1 className="text-3xl sm:text-5xl font-semibold text-[#1F1A17] leading-[1.12] [text-wrap:balance] max-w-xl">
              Authentic regional home meals cooked by women chefs in Indore.
            </h1>
            <p className="mt-4 text-base text-[#4A3B31] max-w-[60ch] leading-relaxed">
              Fresh tiffins for students, PG residents, and professionals across
              Vijay Nagar, Bhawarkuan, and Palasia — backed by intelligent
              demand forecasting so home kitchens cook without waste.
            </p>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setSubView('dishes');
                document
                  .getElementById('marketplace-catalog')
                  ?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="inline-flex items-center gap-2 rounded-lg bg-[#B84A2C] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#9E3C22] transition-colors whitespace-nowrap"
            >
              Browse Regional Dishes
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('cravings')}
              className="inline-flex items-center gap-2 rounded-lg border border-[#D4C8B6] bg-white px-5 py-2.5 text-sm font-medium text-[#1F1A17] hover:bg-[#FAF7F2] transition-colors whitespace-nowrap"
            >
              Request Custom Dish
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('subscriptions')}
              className="inline-flex items-center gap-2 rounded-lg border border-[#D4C8B6] bg-white px-5 py-2.5 text-sm font-medium text-[#1F1A17] hover:bg-[#FAF7F2] transition-colors whitespace-nowrap"
            >
              Daily Tiffin Plans
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-2xl overflow-hidden border border-[#E5DDD0] bg-[#EDE4D5] min-h-[280px]">
          <DishImage
            src="/src/assets/images/hero_home_kitchen_1796908147721.jpg"
            alt="Woman home chef in Indore packing fresh homemade dal, rotis, and sabzi into stainless steel tiffin boxes"
            className="w-full h-full lg:h-full object-cover"
          />
        </div>
      </section>

      {/* Full-width 4-Column Operational Summary Row */}
      <section
        aria-label="Marketplace operational highlights"
        className="grid grid-cols-2 lg:grid-cols-4 gap-4 border-y border-[#E5DDD0] py-5"
      >
        <div>
          <div className="text-xs text-[#6E5644]">Regional Cuisines</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums text-[#1F1A17]">
            7 States
          </div>
          <div className="text-xs text-[#6E5644]">
            Maharashtra to Bengal
          </div>
        </div>
        <div>
          <div className="text-xs text-[#6E5644]">Active Dish Catalog</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums text-[#1F1A17]">
            {dishes.length} Dishes
          </div>
          <div className="text-xs text-[#6E5644]">
            Verified Indore home kitchens
          </div>
        </div>
        <div>
          <div className="text-xs text-[#6E5644]">Hostel Group Orders</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums text-[#1E4D3B]">
            {groups.length} Open
          </div>
          <div className="text-xs text-[#6E5644]">
            Shared hostel drop-off delivery
          </div>
        </div>
        <div>
          <div className="text-xs text-[#6E5644]">Festival Pre-Orders</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums text-[#B84A2C]">
            {boxes.length} Specials
          </div>
          <div className="text-xs text-[#6E5644]">
            Limited batch handmade boxes
          </div>
        </div>
      </section>

      {statusMessage && (
        <div
          role="status"
          className="rounded-lg border border-[#1E4D3B]/30 bg-[#E6F1EC] px-4 py-3 text-sm text-[#1E4D3B]"
        >
          {statusMessage}
        </div>
      )}
      {errorMessage && (
        <div
          role="alert"
          className="rounded-lg border border-[#DC2626]/30 bg-[#FEE2E2] px-4 py-3 text-sm text-[#991B1B]"
        >
          {errorMessage}
        </div>
      )}

      {/* Marketplace Sub-Navigation */}
      <div
        id="marketplace-catalog"
        className="flex flex-wrap items-center justify-between gap-4"
      >
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-1 p-1 bg-[#EFE7DA] rounded-lg max-w-full">
          <button
            type="button"
            onClick={() => setSubView('dishes')}
            className={`px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              subView === 'dishes'
                ? 'bg-white text-[#1F1A17] shadow-sm'
                : 'text-[#6E5644] hover:text-[#1F1A17]'
            }`}
          >
            Regional Dishes
          </button>
          <button
            type="button"
            onClick={() => setSubView('groups')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              subView === 'groups'
                ? 'bg-white text-[#1F1A17] shadow-sm'
                : 'text-[#6E5644] hover:text-[#1F1A17]'
            }`}
          >
            <Users className="w-3.5 h-3.5" aria-hidden="true" />
            Hostel Group Orders ({groups.length})
          </button>
          <button
            type="button"
            onClick={() => setSubView('festive')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              subView === 'festive'
                ? 'bg-white text-[#1F1A17] shadow-sm'
                : 'text-[#6E5644] hover:text-[#1F1A17]'
            }`}
          >
            <Gift className="w-3.5 h-3.5" aria-hidden="true" />
            Festival Food Boxes ({boxes.length})
          </button>
        </div>

        {currentUser && currentUser.role === 'customer' && (
          <div className="text-xs text-[#4A3B31]">
            Signed in as <span className="font-semibold">{currentUser.full_name}</span> ·{' '}
            <span className="tabular-nums">{customerOrders.length}</span> order(s) placed
          </div>
        )}
      </div>

      {/* SUBVIEW 1: REGIONAL DISHES + CONTENT-BASED RECOMMENDER */}
      {subView === 'dishes' && (
        <div className="space-y-8">
          {/* Filters */}
          <div className="rounded-xl bg-white border border-[#E5DDD0] p-4 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="lg:col-span-2 relative">
                <Search
                  className="w-4 h-4 text-[#6E5644] absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  aria-label="Search dishes, cuisines, or home chefs"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search Puranpoli, Litti Chokha, Sunita Tai..."
                  className="w-full rounded-lg border border-[#D8CEBE] bg-[#FAF7F2] pl-9 pr-3 py-2 text-sm text-[#1F1A17]"
                />
              </div>

              <select
                aria-label="Filter by meal slot"
                value={slotFilter}
                onChange={(e) => setSlotFilter(e.target.value)}
                className="rounded-lg border border-[#D8CEBE] bg-[#FAF7F2] px-3 py-2 text-sm"
              >
                <option value="all">All Meal Slots</option>
                <option value="breakfast">Breakfast</option>
                <option value="lunch">Lunch</option>
                <option value="dinner">Dinner</option>
              </select>

              <select
                aria-label="Filter by Indore locality"
                value={localityFilter}
                onChange={(e) => setLocalityFilter(e.target.value)}
                className="rounded-lg border border-[#D8CEBE] bg-[#FAF7F2] px-3 py-2 text-sm"
              >
                {LOCALITIES.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc === 'All' ? 'All Indore Areas' : loc}
                  </option>
                ))}
              </select>

              <label className="flex items-center gap-2 rounded-lg border border-[#D8CEBE] bg-[#FAF7F2] px-3 py-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={jainOnly}
                  onChange={(e) => setJainOnly(e.target.checked)}
                  className="accent-[#1E4D3B]"
                />
                <span>Jain Meals Only</span>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {CUISINE_FILTERS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCuisineFilter(c)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    cuisineFilter === c
                      ? 'bg-[#1F1A17] text-white'
                      : 'bg-[#F2ECE1] text-[#4A3B31] hover:bg-[#E5DDD0]'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          {/* Content-Based Recommendation Strip */}
          {recommendations.length > 0 && (
            <div className="rounded-xl bg-[#F2ECE1] border border-[#E5DDD0] p-5">
              <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-medium text-[#1E4D3B]">
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    Content-Based Metadata Recommender
                  </div>
                  <h2 className="text-lg font-semibold text-[#1F1A17] mt-0.5">
                    Matched to your selected cuisine, slot, and ₹{budgetMax} budget
                  </h2>
                </div>
                <label className="flex items-center gap-2 text-xs text-[#4A3B31]">
                  <span>Max Budget ₹{budgetMax}</span>
                  <input
                    type="range"
                    min={80}
                    max={200}
                    step={10}
                    value={budgetMax}
                    onChange={(e) => setBudgetMax(Number(e.target.value))}
                    className="accent-[#B84A2C]"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {recommendations.map((rec) => {
                  const fullDish = dishes.find(
                    (d) => d.dish_id === rec.dish.dishId,
                  );
                  return (
                    <div
                      key={rec.dish.dishId}
                      className="rounded-lg bg-white border border-[#E5DDD0] p-4 flex flex-col justify-between"
                    >
                      <div>
                        <div className="text-xs text-[#6E5644]">
                          {rec.dish.cuisine} · {rec.dish.indoreArea} · Score{' '}
                          <span className="font-mono tabular-nums">
                            {rec.score}
                          </span>
                        </div>
                        <div className="mt-1 text-base font-semibold text-[#1F1A17]">
                          {rec.dish.dishName}
                        </div>
                        <div className="mt-1.5 text-xs text-[#4A3B31]">
                          {rec.reasons.join(' · ')}
                        </div>
                      </div>
                      <div className="mt-3 pt-3 border-t border-[#F2ECE1] flex items-center justify-between">
                        <span className="text-sm font-semibold tabular-nums text-[#1F1A17]">
                          ₹{rec.dish.priceInr}
                        </span>
                        {fullDish && (
                          <button
                            type="button"
                            onClick={() => openDishDetail(fullDish)}
                            className="text-xs font-semibold text-[#B84A2C] hover:underline"
                          >
                            View & Order
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Regional Dish Grid */}
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div
                  key={n}
                  className="h-80 rounded-xl bg-[#F2ECE1] border border-[#E5DDD0] animate-pulse"
                />
              ))}
            </div>
          ) : dishes.length === 0 ? (
            <div className="rounded-xl bg-white border border-[#E5DDD0] p-10 text-center">
              <p className="text-sm text-[#4A3B31]">
                No dishes match the current filters.
              </p>
              <button
                type="button"
                onClick={() => {
                  setCuisineFilter('All');
                  setSlotFilter('all');
                  setLocalityFilter('All');
                  setJainOnly(false);
                  setSearchQuery('');
                }}
                className="mt-3 rounded-lg bg-[#1F1A17] px-4 py-2 text-xs font-medium text-white"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {dishes.map((dish) => (
                <article
                  key={dish.dish_id}
                  className="group rounded-xl bg-white border border-[#E5DDD0] overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-0.5"
                >
                  <div className="aspect-[4/3] w-full overflow-hidden bg-[#EDE4D5]">
                    <DishImage
                      src={dish.image_url}
                      alt={dish.dish_name}
                      className="w-full h-full"
                    />
                  </div>
                  <div className="p-5 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="text-xs text-[#6E5644]">
                        {dish.cuisine} · {dish.portion_size} · {dish.prep_minutes}{' '}
                        min
                      </div>
                      <h3 className="mt-1 text-lg font-semibold text-[#1F1A17]">
                        {dish.dish_name}
                      </h3>
                      <p className="mt-1.5 text-xs text-[#4A3B31] line-clamp-2 leading-relaxed">
                        {dish.description}
                      </p>
                      <div className="mt-2.5 text-xs text-[#6E5644]">
                        By <span className="font-medium text-[#1F1A17]">{dish.chef_name}</span>{' '}
                        ({dish.chef_locality})
                        {dish.is_jain_supported && ' · Jain Available'}
                      </div>
                      <div className="mt-1 text-xs text-[#6E5644]">
                        {dish.review_count > 0 && dish.avg_rating !== null ? (
                          <span className="inline-flex items-center gap-1 text-[#1E4D3B] font-medium tabular-nums">
                            <Star className="w-3 h-3 fill-current" aria-hidden="true" />
                            {dish.avg_rating} ({dish.review_count} verified review
                            {dish.review_count > 1 ? 's' : ''})
                          </span>
                        ) : (
                          <span>No reviews yet</span>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-[#F2ECE1] flex items-center justify-between">
                      <div>
                        <span className="text-base font-semibold tabular-nums text-[#1F1A17]">
                          ₹{dish.price_inr}
                        </span>
                        <span className="ml-2 text-xs text-[#6E5644] tabular-nums">
                          {dish.chef_remaining_capacity} left
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => openDishDetail(dish)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#B84A2C] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#9E3C22] transition-colors whitespace-nowrap"
                      >
                        <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
                        Order Dish
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}

          {/* Customer Recent Orders Table */}
          {customerOrders.length > 0 && (
            <div className="rounded-xl bg-white border border-[#E5DDD0] p-5">
              <h3 className="text-lg font-semibold text-[#1F1A17] mb-3">
                Your Recent Orders
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E5DDD0] text-[#6E5644]">
                    <tr>
                      <th className="py-2 pr-4">Order ID</th>
                      <th className="py-2 pr-4">Dish</th>
                      <th className="py-2 pr-4">Slot</th>
                      <th className="py-2 pr-4 text-right">Qty</th>
                      <th className="py-2 pr-4 text-right">Total</th>
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2ECE1]">
                    {customerOrders.slice(0, 6).map((o) => (
                      <tr key={o.order_id}>
                        <td className="py-2.5 pr-4 font-mono">{o.order_id}</td>
                        <td className="py-2.5 pr-4 font-medium">{o.dish_name}</td>
                        <td className="py-2.5 pr-4 capitalize">{o.meal_slot}</td>
                        <td className="py-2.5 pr-4 text-right tabular-nums">
                          {o.quantity}
                        </td>
                        <td className="py-2.5 pr-4 text-right tabular-nums">
                          ₹{o.gross_amount_inr}
                        </td>
                        <td className="py-2.5 capitalize text-[#1E4D3B] font-medium">
                          {o.order_status} · {o.payment_status}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* SUBVIEW 2: HOSTEL GROUP ORDERING */}
      {subView === 'groups' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 space-y-4">
            {groups.map((grp) => (
              <div
                key={grp.group_id}
                className="rounded-xl bg-white border border-[#E5DDD0] p-5 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="text-xs text-[#6E5644]">
                      {grp.group_id} · {grp.locality} · {grp.meal_slot} ·{' '}
                      {grp.order_date}
                    </div>
                    <h3 className="text-xl font-semibold text-[#1F1A17] mt-0.5">
                      {grp.hostel_name}
                    </h3>
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-[#6E5644]">
                      {grp.participantCount} participant(s) · {grp.totalPortions}{' '}
                      portions
                    </div>
                    <div className="text-sm font-semibold tabular-nums text-[#1E4D3B]">
                      Delivery share: ₹{grp.deliverySharePerParticipant}/person
                      {grp.estimatedSavingsInr > 0 &&
                        ` · Saves ₹${grp.estimatedSavingsInr} total`}
                    </div>
                  </div>
                </div>

                {grp.chefPrepSummary.length > 0 && (
                  <div className="rounded-lg bg-[#FAF7F2] border border-[#E5DDD0] p-3">
                    <div className="text-xs font-medium text-[#4A3B31] mb-1.5">
                      Combined Chef Preparation Sheet
                    </div>
                    <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-[#1F1A17]">
                      {grp.chefPrepSummary.map((c, idx) => (
                        <span key={idx} className="tabular-nums">
                          {c.dishName} ({c.chefName}):{' '}
                          <strong>{c.combinedQuantity} portions</strong>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#F2ECE1]">
                  <select
                    aria-label={`Select dish for ${grp.hostel_name}`}
                    value={joinDishByGroup[grp.group_id] ?? dishes[0]?.dish_id ?? ''}
                    onChange={(e) =>
                      setJoinDishByGroup((p) => ({
                        ...p,
                        [grp.group_id]: e.target.value,
                      }))
                    }
                    className="flex-1 min-w-[180px] rounded-lg border border-[#D8CEBE] bg-[#FAF7F2] px-3 py-2 text-xs"
                  >
                    {dishes.map((d) => (
                      <option key={d.dish_id} value={d.dish_id}>
                        {d.dish_name} (₹{d.price_inr})
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    aria-label="Portions to add"
                    value={joinQtyByGroup[grp.group_id] ?? 1}
                    onChange={(e) =>
                      setJoinQtyByGroup((p) => ({
                        ...p,
                        [grp.group_id]: Number(e.target.value),
                      }))
                    }
                    className="w-20 rounded-lg border border-[#D8CEBE] bg-[#FAF7F2] px-3 py-2 text-xs tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => handleJoinGroup(grp.group_id)}
                    className="rounded-lg bg-[#B84A2C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#9E3C22] whitespace-nowrap"
                  >
                    Join Group Order
                  </button>
                </div>
              </div>
            ))}
          </div>

          <form
            onSubmit={handleCreateGroup}
            className="lg:col-span-4 rounded-xl bg-[#F2ECE1] border border-[#E5DDD0] p-5 space-y-3.5 h-fit"
          >
            <h3 className="text-lg font-semibold text-[#1F1A17]">
              Start a Hostel Group Order
            </h3>
            <p className="text-xs text-[#4A3B31]">
              Pool dinner or lunch orders to one hostel gate to split the ₹60
              drop-off delivery fee.
            </p>
            <div>
              <label
                htmlFor="grp-hostel"
                className="block text-xs font-medium text-[#4A3B31] mb-1"
              >
                Hostel / PG Name
              </label>
              <input
                id="grp-hostel"
                type="text"
                required
                value={newGroupHostel}
                onChange={(e) => setNewGroupHostel(e.target.value)}
                placeholder="e.g., Holkar Boys Hostel Wing A"
                className="w-full rounded-lg border border-[#D8CEBE] bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="grp-locality"
                className="block text-xs font-medium text-[#4A3B31] mb-1"
              >
                Locality
              </label>
              <select
                id="grp-locality"
                value={newGroupLocality}
                onChange={(e) => setNewGroupLocality(e.target.value)}
                className="w-full rounded-lg border border-[#D8CEBE] bg-white px-3 py-2 text-sm"
              >
                {LOCALITIES.filter((l) => l !== 'All').map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="grp-slot"
                className="block text-xs font-medium text-[#4A3B31] mb-1"
              >
                Meal Slot
              </label>
              <select
                id="grp-slot"
                value={newGroupSlot}
                onChange={(e) =>
                  setNewGroupSlot(e.target.value as 'lunch' | 'dinner')
                }
                className="w-full rounded-lg border border-[#D8CEBE] bg-white px-3 py-2 text-sm"
              >
                <option value="lunch">Lunch</option>
                <option value="dinner">Dinner</option>
              </select>
            </div>
            <button
              type="submit"
              className="w-full rounded-lg bg-[#1E4D3B] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#163A2C]"
            >
              Create Hostel Group
            </button>
          </form>
        </div>
      )}

      {/* SUBVIEW 3: FESTIVAL FOOD BOXES */}
      {subView === 'festive' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {boxes.map((box) => (
            <article
              key={box.box_id}
              className="rounded-xl bg-white border border-[#E5DDD0] overflow-hidden flex flex-col"
            >
              <div className="aspect-[4/3] bg-[#EDE4D5]">
                <DishImage
                  src={box.image_url}
                  alt={box.title}
                  className="w-full h-full"
                />
              </div>
              <div className="p-5 flex-1 flex flex-col justify-between">
                <div>
                  <div className="text-xs text-[#B84A2C] font-medium">
                    {box.festival_name} · {box.cuisine}
                  </div>
                  <h3 className="mt-1 text-lg font-semibold text-[#1F1A17]">
                    {box.title}
                  </h3>
                  <p className="mt-1.5 text-xs text-[#4A3B31] leading-relaxed">
                    {box.description}
                  </p>
                  <div className="mt-3 text-xs text-[#6E5644] tabular-nums">
                    Chef {box.chef_name} · Delivery {box.delivery_date} ·{' '}
                    <strong>{box.remaining_inventory}</strong> /{' '}
                    {box.total_inventory} boxes left
                  </div>
                </div>
                <div className="mt-4 pt-3 border-t border-[#F2ECE1] flex items-center justify-between">
                  <span className="text-base font-semibold tabular-nums">
                    ₹{box.price_inr}
                  </span>
                  <button
                    type="button"
                    disabled={box.remaining_inventory <= 0}
                    onClick={() => handlePreorderBox(box.box_id)}
                    className="rounded-lg bg-[#B84A2C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#9E3C22] disabled:opacity-50"
                  >
                    {box.remaining_inventory > 0 ? 'Pre-Order Box' : 'Sold Out'}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Dish Detail & Order Checkout Modal */}
      {selectedDish && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pdp-title"
        >
          <div className="w-full max-w-2xl rounded-xl bg-[#FAF7F2] border border-[#E5DDD0] overflow-hidden shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="grid grid-cols-1 md:grid-cols-2">
              <div className="bg-[#EDE4D5] aspect-[4/3] md:aspect-auto md:h-full min-h-[240px]">
                <DishImage
                  src={selectedDish.image_url}
                  alt={selectedDish.dish_name}
                  className="w-full h-full"
                />
              </div>
              <div className="p-6 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs text-[#6E5644]">
                      {selectedDish.cuisine} · {selectedDish.portion_size}
                    </div>
                    <h2
                      id="pdp-title"
                      className="text-xl font-semibold text-[#1F1A17] mt-0.5"
                    >
                      {selectedDish.dish_name}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedDish(null)}
                    aria-label="Close dish details"
                    className="p-1.5 rounded-lg text-[#6E5644] hover:bg-[#EFE7DA]"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>

                <p className="text-xs text-[#4A3B31] leading-relaxed">
                  {selectedDish.description}
                </p>

                <div className="text-xs text-[#6E5644]">
                  Prepared by{' '}
                  <strong className="text-[#1F1A17]">
                    {selectedDish.chef_name}
                  </strong>{' '}
                  in {selectedDish.chef_locality} · Prep {selectedDish.prep_minutes}{' '}
                  min
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="pdp-slot"
                      className="block text-xs font-medium text-[#4A3B31] mb-1"
                    >
                      Meal Slot
                    </label>
                    <select
                      id="pdp-slot"
                      value={orderSlot}
                      onChange={(e) =>
                        setOrderSlot(
                          e.target.value as 'breakfast' | 'lunch' | 'dinner',
                        )
                      }
                      className="w-full rounded-lg border border-[#D8CEBE] bg-white px-2.5 py-1.5 text-xs"
                    >
                      {selectedDish.supported_slots.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="pdp-qty"
                      className="block text-xs font-medium text-[#4A3B31] mb-1"
                    >
                      Quantity
                    </label>
                    <input
                      id="pdp-qty"
                      type="number"
                      min={1}
                      max={selectedDish.chef_remaining_capacity}
                      value={orderQty}
                      onChange={(e) => setOrderQty(Number(e.target.value))}
                      className="w-full rounded-lg border border-[#D8CEBE] bg-white px-2.5 py-1.5 text-xs tabular-nums"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="pdp-locality"
                    className="block text-xs font-medium text-[#4A3B31] mb-1"
                  >
                    Indore Delivery Area
                  </label>
                  <select
                    id="pdp-locality"
                    value={orderLocality}
                    onChange={(e) => setOrderLocality(e.target.value)}
                    className="w-full rounded-lg border border-[#D8CEBE] bg-white px-2.5 py-1.5 text-xs"
                  >
                    {LOCALITIES.filter((l) => l !== 'All').map((loc) => (
                      <option key={loc} value={loc}>
                        {loc}
                      </option>
                    ))}
                  </select>
                </div>

                <label className="flex items-center gap-2 text-xs text-[#6E5644]">
                  <input
                    type="checkbox"
                    checked={simulateFail}
                    onChange={(e) => setSimulateFail(e.target.checked)}
                  />
                  <span>Simulate payment gateway decline (failure test)</span>
                </label>

                <button
                  type="button"
                  onClick={handlePlaceOrder}
                  className="w-full rounded-lg bg-[#B84A2C] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#9E3C22] tabular-nums"
                >
                  Confirm & Pay ₹{selectedDish.price_inr * orderQty}
                </button>
              </div>
            </div>

            <div className="p-6 border-t border-[#E5DDD0] bg-white">
              <h3 className="text-sm font-semibold text-[#1F1A17] mb-2">
                Verified Customer Reviews ({dishReviews.length})
              </h3>
              {dishReviews.length === 0 ? (
                <p className="text-xs text-[#6E5644]">
                  No delivered order reviews recorded for this dish yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {dishReviews.map((rev) => (
                    <div
                      key={rev.review_id}
                      className="rounded-lg bg-[#FAF7F2] border border-[#E5DDD0] p-3 text-xs"
                    >
                      <div className="flex items-center justify-between text-[#1F1A17] font-medium">
                        <span>{rev.customer_name}</span>
                        <span className="tabular-nums text-[#1E4D3B]">
                          {rev.rating}/5 Stars
                        </span>
                      </div>
                      <p className="mt-1 text-[#4A3B31]">{rev.comment}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
