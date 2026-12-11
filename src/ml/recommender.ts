import type { Cuisine, DishCategory, MealSlot } from './types';

export interface RecommendableDish {
  dishId: string;
  dishName: string;
  cuisine: Cuisine;
  dishCategory: DishCategory;
  priceInr: number;
  supportedSlots: MealSlot[];
  isVegetarian: boolean;
  isJainSupported: boolean;
  isAvailable: boolean;
  chefAvailable: boolean;
  chefName: string;
  indoreArea: string;
  prepMinutes: number;
}

export interface RecommendationRequest {
  preferredCuisines?: Cuisine[];
  previousOrderedDishIds?: string[];
  vegetarianOnly?: boolean;
  jainOnly?: boolean;
  maxPriceInr?: number;
  mealSlot?: MealSlot;
  topK?: number;
}

export interface DishRecommendationItem {
  dish: RecommendableDish;
  score: number;
  engineType: 'content_based_metadata_filtering';
  reasons: string[];
}

/**
 * Content-based recommender using explicit dish metadata and optional past order IDs.
 * Never fabricates customer behavior or claims collaborative learning without real interaction logs.
 */
export function recommendDishesContentBased(
  catalog: RecommendableDish[],
  req: RecommendationRequest,
): DishRecommendationItem[] {
  const preferredCuisines = new Set(req.preferredCuisines ?? []);
  const previousIds = new Set(req.previousOrderedDishIds ?? []);
  const previousDishes = catalog.filter((d) => previousIds.has(d.dishId));
  const priorCuisines = new Set(previousDishes.map((d) => d.cuisine));
  const priorCategories = new Set(previousDishes.map((d) => d.dishCategory));
  const topK = Math.max(1, Math.min(20, req.topK ?? 6));

  const eligible = catalog.filter((dish) => {
    if (!dish.isAvailable || !dish.chefAvailable) return false;
    if (req.vegetarianOnly && !dish.isVegetarian) return false;
    if (req.jainOnly && !dish.isJainSupported) return false;
    if (req.mealSlot && !dish.supportedSlots.includes(req.mealSlot)) return false;
    if (
      typeof req.maxPriceInr === 'number' &&
      req.maxPriceInr > 0 &&
      dish.priceInr > req.maxPriceInr * 1.15
    ) {
      return false;
    }
    return true;
  });

  const scored: DishRecommendationItem[] = eligible.map((dish) => {
    let score = 0;
    const reasons: string[] = [];

    if (preferredCuisines.has(dish.cuisine)) {
      score += 0.42;
      reasons.push(`Matches selected ${dish.cuisine} cuisine`);
    } else if (priorCuisines.has(dish.cuisine)) {
      score += 0.3;
      reasons.push(`Similar cuisine to past order (${dish.cuisine})`);
    } else {
      score += 0.08;
    }

    if (priorCategories.has(dish.dishCategory)) {
      score += 0.18;
      reasons.push(`Matches preferred dish style (${dish.dishCategory.replace('_', ' ')})`);
    }

    if (typeof req.maxPriceInr === 'number' && req.maxPriceInr > 0) {
      if (dish.priceInr <= req.maxPriceInr) {
        score += 0.2;
        reasons.push(`Within ₹${req.maxPriceInr} budget`);
      } else {
        score += 0.05;
      }
    } else {
      score += 0.12;
    }

    if (req.mealSlot && dish.supportedSlots.includes(req.mealSlot)) {
      score += 0.15;
      reasons.push(`Freshly prepared for ${req.mealSlot}`);
    }

    if (req.jainOnly && dish.isJainSupported) {
      score += 0.1;
      reasons.push('Jain-friendly preparation');
    } else if (req.vegetarianOnly && dish.isVegetarian) {
      score += 0.05;
      reasons.push('100% vegetarian kitchen');
    }

    // Small tie-breaker favoring faster prep when scores tie
    const prepBonus = Math.max(0, (60 - dish.prepMinutes) / 1000);
    score = Number(Math.min(1, score + prepBonus).toFixed(4));

    if (reasons.length === 0) {
      reasons.push(`${dish.cuisine} regional specialty by ${dish.chefName}`);
    }

    return {
      dish,
      score,
      engineType: 'content_based_metadata_filtering',
      reasons,
    };
  });

  return scored.sort((a, b) => b.score - a.score).slice(0, topK);
}
