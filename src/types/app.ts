export type UserRole = 'customer' | 'chef' | 'admin';

export interface AuthUser {
  user_id: string;
  email: string;
  full_name: string;
  role: UserRole;
  locality: string;
  chef_id?: string | null;
}

export interface DishItem {
  dish_id: string;
  chef_id: string;
  chef_name: string;
  chef_locality: string;
  chef_verified: boolean;
  chef_remaining_capacity: number;
  dish_name: string;
  cuisine: string;
  dish_category: string;
  description: string;
  portion_size: string;
  price_inr: number;
  prep_minutes: number;
  supported_slots: Array<'breakfast' | 'lunch' | 'dinner'>;
  is_vegetarian: boolean;
  is_jain_supported: boolean;
  is_available: boolean;
  image_url: string;
  avg_rating: number | null;
  review_count: number;
  is_demo_seed: boolean;
}

export interface DishReview {
  review_id: string;
  order_id: string;
  dish_id: string;
  chef_id: string;
  customer_name: string;
  rating: number;
  comment: string;
  created_at: string;
}

export interface RecommendationItem {
  dish: {
    dishId: string;
    dishName: string;
    cuisine: string;
    dishCategory: string;
    priceInr: number;
    supportedSlots: string[];
    isVegetarian: boolean;
    isJainSupported: boolean;
    chefName: string;
    indoreArea: string;
    prepMinutes: number;
  };
  score: number;
  engineType: 'content_based_metadata_filtering';
  reasons: string[];
}

export interface GroupOrderView {
  group_id: string;
  hostel_name: string;
  locality: string;
  meal_slot: string;
  order_date: string;
  join_deadline: string;
  base_delivery_fee_inr: number;
  status: string;
  participantCount: number;
  totalPortions: number;
  subtotalInr: number;
  deliverySharePerParticipant: number;
  estimatedSavingsInr: number;
  items: Array<{
    item_id: string;
    customer_name: string;
    dish_name: string;
    chef_name: string;
    quantity: number;
    unit_price_inr: number;
  }>;
  chefPrepSummary: Array<{
    dishName: string;
    chefName: string;
    combinedQuantity: number;
  }>;
}

export interface FestivalBoxView {
  box_id: string;
  chef_id: string;
  chef_name: string;
  chef_locality: string;
  title: string;
  festival_name: string;
  cuisine: string;
  description: string;
  price_inr: number;
  total_inventory: number;
  remaining_inventory: number;
  preorder_deadline: string;
  delivery_date: string;
  image_url: string;
}

export interface SubscriptionView {
  sub_id: string;
  chef_id: string;
  chef_name: string;
  chef_locality: string;
  plan_type: string;
  meal_slots_json: string;
  dietary_preference: string;
  total_meals: number;
  remaining_meals: number;
  price_paid_inr: number;
  start_date: string;
  end_date: string;
  status: 'active' | 'paused' | 'completed' | 'cancelled';
  skipped_dates_json: string;
  delivery_locality: string;
}

export interface CravingView {
  craving_id: string;
  dish_name: string;
  cuisine: string;
  quantity: number;
  preferred_date: string;
  meal_slot: string;
  delivery_locality: string;
  special_instructions: string;
  status: string;
  approved_proposal_id: string | null;
  payment_status: string;
  proposals: Array<{
    proposal_id: string;
    chef_id: string;
    chef_name: string;
    chef_locality: string;
    proposed_price_inr: number;
    prep_minutes: number;
    chef_note: string;
    status: string;
  }>;
}

export interface ChefMatchOutput {
  chefId: string;
  fullName: string;
  locality: string;
  distanceKm: number;
  score: number;
  maxPossibleScore: number;
  scoringMethod: 'deterministic_weighted_scoring';
  eligible: boolean;
  ineligibleReason?: string;
}

export interface DemandPredictionResponse {
  dish_id: string;
  dish_name: string;
  meal_slot: string;
  order_date: string;
  predicted_quantity: number;
  demand_category: 'low' | 'moderate' | 'high' | 'surge';
  prediction_interval: {
    lower: number;
    upper: number;
    confidence_level: number;
  };
  confirmed_orders: number;
  chef_capacity: number;
  recommended_prep_quantity: number;
  potential_excess_units: number;
  overproduction_risk: 'low' | 'moderate' | 'high';
  served_by_version_id: string;
  served_by_version_number: number;
  latency_ms: number;
}
