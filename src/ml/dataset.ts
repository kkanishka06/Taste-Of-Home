import crypto from 'node:crypto';
import type {
  CustomerSegment,
  DemandRecord,
  DishCatalogItem,
  MealSlot,
  Season,
} from './types';

export const INDORE_DISH_CATALOG: DishCatalogItem[] = [
  {
    dishId: 'MH_PURANPOLI',
    dishName: 'Puranpoli with Katachi Amti',
    cuisine: 'Maharashtra',
    dishCategory: 'sweet_festive',
    basePriceInr: 140,
    supportedSlots: ['lunch', 'dinner'],
    isVegetarian: true,
    isJainSupported: false,
    defaultPrepMinutes: 45,
    baseDailyDemand: 18,
    typicalChefCapacity: 32,
  },
  {
    dishId: 'MH_MISAL_PAV',
    dishName: 'Kolhapuri Misal Pav',
    cuisine: 'Maharashtra',
    dishCategory: 'street_homestyle',
    basePriceInr: 110,
    supportedSlots: ['breakfast', 'lunch'],
    isVegetarian: true,
    isJainSupported: false,
    defaultPrepMinutes: 30,
    baseDailyDemand: 28,
    typicalChefCapacity: 45,
  },
  {
    dishId: 'MH_THALIPEETH',
    dishName: 'Bhajani Thalipeeth & Curd',
    cuisine: 'Maharashtra',
    dishCategory: 'snack',
    basePriceInr: 95,
    supportedSlots: ['breakfast', 'dinner'],
    isVegetarian: true,
    isJainSupported: true,
    defaultPrepMinutes: 25,
    baseDailyDemand: 20,
    typicalChefCapacity: 35,
  },
  {
    dishId: 'BR_LITTI_CHOKHA',
    dishName: 'Sattu Litti Chokha (Ghee)',
    cuisine: 'Bihar',
    dishCategory: 'thali_meal',
    basePriceInr: 130,
    supportedSlots: ['lunch', 'dinner'],
    isVegetarian: true,
    isJainSupported: false,
    defaultPrepMinutes: 40,
    baseDailyDemand: 24,
    typicalChefCapacity: 40,
  },
  {
    dishId: 'BR_THEKUA',
    dishName: 'Traditional Wheat Thekua Box',
    cuisine: 'Bihar',
    dishCategory: 'sweet_festive',
    basePriceInr: 160,
    supportedSlots: ['breakfast', 'dinner'],
    isVegetarian: true,
    isJainSupported: true,
    defaultPrepMinutes: 50,
    baseDailyDemand: 12,
    typicalChefCapacity: 30,
  },
  {
    dishId: 'GJ_DHOKLA',
    dishName: 'Khaman Dhokla Platter',
    cuisine: 'Gujarat',
    dishCategory: 'snack',
    basePriceInr: 85,
    supportedSlots: ['breakfast', 'lunch'],
    isVegetarian: true,
    isJainSupported: true,
    defaultPrepMinutes: 25,
    baseDailyDemand: 30,
    typicalChefCapacity: 50,
  },
  {
    dishId: 'GJ_THEPLA',
    dishName: 'Methi Thepla & Chunda Meal',
    cuisine: 'Gujarat',
    dishCategory: 'thali_meal',
    basePriceInr: 105,
    supportedSlots: ['breakfast', 'lunch', 'dinner'],
    isVegetarian: true,
    isJainSupported: true,
    defaultPrepMinutes: 25,
    baseDailyDemand: 26,
    typicalChefCapacity: 45,
  },
  {
    dishId: 'PB_CHOLE_BHATURE',
    dishName: 'Homestyle Chole Bhature',
    cuisine: 'Punjab',
    dishCategory: 'street_homestyle',
    basePriceInr: 135,
    supportedSlots: ['breakfast', 'lunch'],
    isVegetarian: true,
    isJainSupported: false,
    defaultPrepMinutes: 35,
    baseDailyDemand: 32,
    typicalChefCapacity: 50,
  },
  {
    dishId: 'PB_RAJMA_CHAWAL',
    dishName: 'Punjabi Rajma Chawal Bowl',
    cuisine: 'Punjab',
    dishCategory: 'rice_combo',
    basePriceInr: 125,
    supportedSlots: ['lunch', 'dinner'],
    isVegetarian: true,
    isJainSupported: false,
    defaultPrepMinutes: 35,
    baseDailyDemand: 34,
    typicalChefCapacity: 55,
  },
  {
    dishId: 'RJ_DAL_BAATI',
    dishName: 'Dal Baati Churma Thali',
    cuisine: 'Rajasthan',
    dishCategory: 'thali_meal',
    basePriceInr: 165,
    supportedSlots: ['lunch', 'dinner'],
    isVegetarian: true,
    isJainSupported: true,
    defaultPrepMinutes: 50,
    baseDailyDemand: 25,
    typicalChefCapacity: 40,
  },
  {
    dishId: 'SI_IDLI',
    dishName: 'Soft Mallige Idli & Sambar',
    cuisine: 'South India',
    dishCategory: 'snack',
    basePriceInr: 80,
    supportedSlots: ['breakfast', 'dinner'],
    isVegetarian: true,
    isJainSupported: false,
    defaultPrepMinutes: 20,
    baseDailyDemand: 35,
    typicalChefCapacity: 60,
  },
  {
    dishId: 'SI_DOSA',
    dishName: 'Crispy Masala Dosa & Chutney',
    cuisine: 'South India',
    dishCategory: 'street_homestyle',
    basePriceInr: 105,
    supportedSlots: ['breakfast', 'dinner'],
    isVegetarian: true,
    isJainSupported: false,
    defaultPrepMinutes: 20,
    baseDailyDemand: 33,
    typicalChefCapacity: 55,
  },
  {
    dishId: 'SI_APPAM',
    dishName: 'Appam with Vegetable Stew',
    cuisine: 'South India',
    dishCategory: 'thali_meal',
    basePriceInr: 130,
    supportedSlots: ['breakfast', 'dinner'],
    isVegetarian: true,
    isJainSupported: false,
    defaultPrepMinutes: 30,
    baseDailyDemand: 16,
    typicalChefCapacity: 30,
  },
  {
    dishId: 'WB_LUCHI_ALOO',
    dishName: 'Luchi & Bengali Aloo Dum',
    cuisine: 'Bengal',
    dishCategory: 'thali_meal',
    basePriceInr: 120,
    supportedSlots: ['breakfast', 'dinner'],
    isVegetarian: true,
    isJainSupported: false,
    defaultPrepMinutes: 30,
    baseDailyDemand: 19,
    typicalChefCapacity: 35,
  },
  {
    dishId: 'WB_MISHTI',
    dishName: 'Homemade Mishti Doi & Sandesh',
    cuisine: 'Bengal',
    dishCategory: 'sweet_festive',
    basePriceInr: 115,
    supportedSlots: ['lunch', 'dinner'],
    isVegetarian: true,
    isJainSupported: true,
    defaultPrepMinutes: 40,
    baseDailyDemand: 15,
    typicalChefCapacity: 30,
  },
];

export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function getSeasonForMonth(monthIndexZeroBased: number): Season {
  if (monthIndexZeroBased === 11 || monthIndexZeroBased <= 1) return 'winter';
  if (monthIndexZeroBased >= 2 && monthIndexZeroBased <= 5) return 'summer';
  if (monthIndexZeroBased >= 6 && monthIndexZeroBased <= 8) return 'monsoon';
  return 'festive_autumn';
}

const SYNTHETIC_FESTIVAL_DATES: Record<string, string> = {
  '2026-08-26': 'Ganesh Chaturthi Eve',
  '2026-08-27': 'Ganesh Chaturthi',
  '2026-09-05': 'Anant Chaturdashi',
  '2026-10-20': 'Navratri Saptami',
  '2026-10-24': 'Dussehra',
  '2026-11-08': 'Diwali Eve',
  '2026-11-09': 'Diwali',
  '2026-11-15': 'Chhath Puja',
};

function selectSegmentForSlot(
  slot: MealSlot,
  dayOfWeek: number,
  rng: () => number,
): CustomerSegment {
  const r = rng();
  if (dayOfWeek === 0 || dayOfWeek === 6) {
    if (r < 0.35) return 'family_household';
    if (r < 0.72) return 'hostel_student';
    if (r < 0.88) return 'pg_resident';
    return 'working_professional';
  }
  if (slot === 'lunch') {
    if (r < 0.42) return 'hostel_student';
    if (r < 0.75) return 'working_professional';
    if (r < 0.9) return 'pg_resident';
    return 'family_household';
  }
  if (slot === 'breakfast') {
    if (r < 0.48) return 'hostel_student';
    if (r < 0.78) return 'pg_resident';
    return 'working_professional';
  }
  if (r < 0.44) return 'hostel_student';
  if (r < 0.74) return 'pg_resident';
  if (r < 0.9) return 'working_professional';
  return 'family_household';
}

export interface GenerateSyntheticDatasetOptions {
  days?: number;
  startDate?: string;
  seed?: number;
}

/**
 * Generates a clearly labeled synthetic Indore historical order demand dataset.
 * Lagged features (prev_slot_demand, rolling_7d_avg_demand, local_demand_trend)
 * are computed strictly from past dates (< current day) so there is zero target leakage.
 */
export function generateSyntheticIndoreDataset(
  options: GenerateSyntheticDatasetOptions = {},
): DemandRecord[] {
  const days = options.days ?? 120;
  const startDateStr = options.startDate ?? '2026-08-01';
  const seed = options.seed ?? 202602;
  const rng = createSeededRng(seed);

  const startMs = Date.parse(`${startDateStr}T00:00:00Z`);
  if (Number.isNaN(startMs)) {
    throw new Error(`Invalid startDate: ${startDateStr}`);
  }

  // Track historical demand per (dishId, mealSlot) strictly by prior dates
  const historyByDishSlot = new Map<string, number[]>();
  const records: DemandRecord[] = [];

  for (let d = 0; d < days; d++) {
    const currentDate = new Date(startMs + d * 86_400_000);
    const orderDate = currentDate.toISOString().slice(0, 10);
    const dayOfWeek = currentDate.getUTCDay();
    const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
    const season = getSeasonForMonth(currentDate.getUTCMonth());
    const festivalName = SYNTHETIC_FESTIVAL_DATES[orderDate] ?? null;
    const isFestival: 0 | 1 = festivalName ? 1 : 0;

    // Gentle upward organic marketplace adoption over 120 days in Indore
    const growthMultiplier = 1 + (d / days) * 0.18;

    for (const dish of INDORE_DISH_CATALOG) {
      for (const slot of dish.supportedSlots) {
        const key = `${dish.dishId}__${slot}`;
        const past = historyByDishSlot.get(key) ?? [];

        const prevSlotDemand =
          past.length > 0 ? past[past.length - 1] : dish.baseDailyDemand;
        const last7 = past.slice(-7);
        const rolling7dAvg =
          last7.length > 0
            ? Number(
                (last7.reduce((sum, v) => sum + v, 0) / last7.length).toFixed(2),
              )
            : dish.baseDailyDemand;

        const prior14 = past.slice(-21, -7);
        const prior14Avg =
          prior14.length > 0
            ? prior14.reduce((sum, v) => sum + v, 0) / prior14.length
            : rolling7dAvg;
        const rawTrend = prior14Avg > 0 ? rolling7dAvg / prior14Avg : 1;
        const localDemandTrend = Number(
          Math.max(0.65, Math.min(1.5, rawTrend)).toFixed(3),
        );

        const segment = selectSegmentForSlot(slot, dayOfWeek, rng);
        const priceNoise = (rng() - 0.5) * 10;
        const effectivePrice = Math.max(
          50,
          Math.round((dish.basePriceInr + priceNoise) / 5) * 5,
        );
        const chefCapacity = Math.max(
          15,
          dish.typicalChefCapacity + Math.round((rng() - 0.5) * 6),
        );

        // Realistic demand drivers (used only to generate synthetic target)
        let multiplier = growthMultiplier;

        if (slot === 'lunch') multiplier *= 1.18;
        else if (slot === 'dinner') multiplier *= 1.08;
        else multiplier *= 0.88;

        if (isWeekend) {
          multiplier *= dish.dishCategory === 'sweet_festive' ? 1.32 : 1.2;
        }

        if (isFestival === 1) {
          multiplier *=
            dish.dishCategory === 'sweet_festive'
              ? 1.85
              : dish.dishCategory === 'thali_meal'
                ? 1.35
                : 1.15;
        }

        if (season === 'monsoon' && dish.dishCategory === 'street_homestyle') {
          multiplier *= 1.16;
        } else if (season === 'winter' && dish.cuisine === 'Punjab') {
          multiplier *= 1.14;
        } else if (season === 'festive_autumn' && dish.cuisine === 'Bengal') {
          multiplier *= 1.15;
        }

        if (segment === 'hostel_student') multiplier *= 1.15;
        else if (segment === 'family_household') multiplier *= 1.1;

        // Price elasticity relative to base price
        const priceRatio = dish.basePriceInr / effectivePrice;
        multiplier *= Math.pow(priceRatio, 0.7);

        // Autoregressive continuity + Gaussian-like noise
        const gaussianNoise = (rng() + rng() + rng() - 1.5) * 2.2;
        const meanExpected =
          0.65 * (dish.baseDailyDemand * multiplier) + 0.35 * rolling7dAvg;
        const rawDemand = Math.round(meanExpected + gaussianNoise);
        const actualDemand = Math.max(
          2,
          Math.min(chefCapacity + 12, rawDemand),
        );

        records.push({
          record_id: `SYN-${orderDate}-${dish.dishId}-${slot}`,
          order_date: orderDate,
          dish_id: dish.dishId,
          dish_name: dish.dishName,
          cuisine: dish.cuisine,
          dish_category: dish.dishCategory,
          meal_slot: slot,
          day_of_week: dayOfWeek,
          season,
          is_festival: isFestival,
          festival_name: festivalName,
          price: effectivePrice,
          customer_segment: segment,
          chef_capacity: chefCapacity,
          prev_slot_demand: prevSlotDemand,
          rolling_7d_avg_demand: rolling7dAvg,
          local_demand_trend: localDemandTrend,
          actual_demand: actualDemand,
          data_source: 'synthetic_indore_v1',
        });

        past.push(actualDemand);
        historyByDishSlot.set(key, past);
      }
    }
  }

  return records;
}

export function computeDatasetFingerprint(records: DemandRecord[]): string {
  const hash = crypto.createHash('sha256');
  for (const r of records) {
    hash.update(
      `${r.record_id}|${r.order_date}|${r.dish_id}|${r.meal_slot}|${r.price}|${r.actual_demand}\n`,
    );
  }
  return hash.digest('hex').slice(0, 16);
}
