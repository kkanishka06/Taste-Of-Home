import { INDORE_DISH_CATALOG } from './dataset';
import {
  predictDishDemandWithWastePlan,
  type DemandPredictionOutput,
} from './forecasting';
import type { TrainedModelArtifact } from './models';
import { MLOpsRegistryService, type ModelVersionRecord } from './registry';
import type {
  Cuisine,
  CustomerSegment,
  DemandRecord,
  DishCategory,
  MealSlot,
  Season,
} from './types';
import {
  VALID_CUSTOMER_SEGMENTS,
  VALID_DISH_CATEGORIES,
  VALID_CUISINES,
  VALID_MEAL_SLOTS,
  VALID_SEASONS,
} from './validation';

export interface PredictionInputPayload {
  order_date: string;
  dish_id: string;
  dish_name?: string;
  cuisine?: Cuisine;
  dish_category?: DishCategory;
  meal_slot: MealSlot;
  season?: Season;
  is_festival?: 0 | 1;
  price?: number;
  customer_segment?: CustomerSegment;
  chef_capacity?: number;
  prev_slot_demand?: number;
  rolling_7d_avg_demand?: number;
  local_demand_trend?: number;
  confirmed_orders?: number;
}

export interface ServedPredictionResponse extends DemandPredictionOutput {
  served_by_version_id: string;
  served_by_version_number: number;
  latency_ms: number;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function inferSeasonFromIsoDate(isoDate: string): Season {
  const month = Number(isoDate.slice(5, 7)) - 1;
  if (month === 11 || month <= 1) return 'winter';
  if (month >= 2 && month <= 5) return 'summer';
  if (month >= 6 && month <= 8) return 'monsoon';
  return 'festive_autumn';
}

export function validateAndNormalizePredictionInput(
  payload: PredictionInputPayload,
): DemandRecord & { confirmed_orders: number } {
  if (!payload || typeof payload !== 'object') {
    throw new Error('Prediction payload must be a JSON object.');
  }
  if (!payload.order_date || !ISO_DATE_RE.test(payload.order_date)) {
    throw new Error('order_date is required in YYYY-MM-DD format.');
  }
  if (!payload.dish_id || typeof payload.dish_id !== 'string') {
    throw new Error('dish_id is required.');
  }
  if (!VALID_MEAL_SLOTS.has(payload.meal_slot)) {
    throw new Error(`Invalid meal_slot: ${payload.meal_slot}`);
  }

  const catalogDish = INDORE_DISH_CATALOG.find(
    (d) => d.dishId === payload.dish_id,
  );
  const cuisine = payload.cuisine ?? catalogDish?.cuisine;
  const dishCategory = payload.dish_category ?? catalogDish?.dishCategory;
  if (!cuisine || !VALID_CUISINES.has(cuisine)) {
    throw new Error(`Valid cuisine is required (unknown dish_id ${payload.dish_id}).`);
  }
  if (!dishCategory || !VALID_DISH_CATEGORIES.has(dishCategory)) {
    throw new Error('Valid dish_category is required.');
  }

  const season = payload.season ?? inferSeasonFromIsoDate(payload.order_date);
  if (!VALID_SEASONS.has(season)) {
    throw new Error(`Invalid season: ${season}`);
  }

  const segment = payload.customer_segment ?? 'hostel_student';
  if (!VALID_CUSTOMER_SEGMENTS.has(segment)) {
    throw new Error(`Invalid customer_segment: ${segment}`);
  }

  const price = payload.price ?? catalogDish?.basePriceInr ?? 120;
  if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0 || price > 5000) {
    throw new Error('price must be a positive number <= 5000.');
  }

  const chefCapacity =
    payload.chef_capacity ?? catalogDish?.typicalChefCapacity ?? 35;
  if (
    typeof chefCapacity !== 'number' ||
    !Number.isFinite(chefCapacity) ||
    chefCapacity < 1 ||
    chefCapacity > 500
  ) {
    throw new Error('chef_capacity must be between 1 and 500.');
  }

  const baseDemand = catalogDish?.baseDailyDemand ?? 20;
  const prevSlotDemand = payload.prev_slot_demand ?? baseDemand;
  const rolling7d = payload.rolling_7d_avg_demand ?? baseDemand;
  const trend = payload.local_demand_trend ?? 1.0;

  if (prevSlotDemand < 0 || rolling7d < 0 || trend <= 0) {
    throw new Error('Historical demand features must be non-negative.');
  }

  const dayOfWeek = new Date(`${payload.order_date}T00:00:00Z`).getUTCDay();
  const isFestival: 0 | 1 = payload.is_festival === 1 ? 1 : 0;
  const confirmedOrders = Math.max(0, Math.round(payload.confirmed_orders ?? 0));

  return {
    record_id: `INF-${payload.order_date}-${payload.dish_id}-${payload.meal_slot}`,
    order_date: payload.order_date,
    dish_id: payload.dish_id,
    dish_name: payload.dish_name ?? catalogDish?.dishName ?? payload.dish_id,
    cuisine,
    dish_category: dishCategory,
    meal_slot: payload.meal_slot,
    day_of_week: dayOfWeek,
    season,
    is_festival: isFestival,
    festival_name: isFestival === 1 ? 'Festival Demand Window' : null,
    price,
    customer_segment: segment,
    chef_capacity: chefCapacity,
    prev_slot_demand: prevSlotDemand,
    rolling_7d_avg_demand: rolling7d,
    local_demand_trend: trend,
    actual_demand: 0, // placeholder only; never used in inference
    data_source: 'synthetic_indore_v1',
    confirmed_orders: confirmedOrders,
  };
}

export class DemandModelServingService {
  private readonly registry: MLOpsRegistryService;
  private cachedVersionId: string | null = null;
  private cachedArtifact: TrainedModelArtifact | null = null;
  private cachedVersionMeta: ModelVersionRecord | null = null;

  constructor(registry: MLOpsRegistryService) {
    this.registry = registry;
  }

  invalidateCache(): void {
    this.cachedVersionId = null;
    this.cachedArtifact = null;
    this.cachedVersionMeta = null;
  }

  getActiveProductionModel(): {
    meta: ModelVersionRecord;
    artifact: TrainedModelArtifact;
  } {
    const prod = this.registry.getProductionModel('IndoreDemandForecaster');
    if (!prod) {
      throw new Error(
        'No Production model is currently active in the Model Registry.',
      );
    }

    if (
      this.cachedVersionId === prod.version_id &&
      this.cachedArtifact &&
      this.cachedVersionMeta
    ) {
      return { meta: this.cachedVersionMeta, artifact: this.cachedArtifact };
    }

    const artifact = this.registry.loadModelArtifact(prod.version_id);
    this.cachedVersionId = prod.version_id;
    this.cachedArtifact = artifact;
    this.cachedVersionMeta = prod;
    return { meta: prod, artifact };
  }

  predict(payload: PredictionInputPayload): ServedPredictionResponse {
    const started = performance.now();
    const normalized = validateAndNormalizePredictionInput(payload);
    const { meta, artifact } = this.getActiveProductionModel();
    const result = predictDishDemandWithWastePlan(
      artifact,
      normalized,
      normalized.confirmed_orders,
    );
    const latencyMs = Number((performance.now() - started).toFixed(2));

    return {
      ...result,
      served_by_version_id: meta.version_id,
      served_by_version_number: meta.version_number,
      latency_ms: latencyMs,
    };
  }

  predictBatch(
    payloads: PredictionInputPayload[],
  ): ServedPredictionResponse[] {
    if (!Array.isArray(payloads) || payloads.length === 0) {
      throw new Error('Batch predictions require a non-empty array.');
    }
    if (payloads.length > 100) {
      throw new Error('Batch limit is 100 items per request.');
    }
    return payloads.map((p) => this.predict(p));
  }
}
