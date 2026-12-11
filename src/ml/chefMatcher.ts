import type { Cuisine, MealSlot } from './types';

export type IndoreLocality =
  | 'Vijay Nagar'
  | 'Bhawarkuan'
  | 'Palasia'
  | 'Rau'
  | 'LIG Colony'
  | 'Geeta Bhawan'
  | 'Sudama Nagar';

const LOCALITY_COORDS: Record<IndoreLocality, { lat: number; lon: number }> = {
  'Vijay Nagar': { lat: 22.7533, lon: 75.8937 },
  Bhawarkuan: { lat: 22.6928, lon: 75.8676 },
  Palasia: { lat: 22.7244, lon: 75.8839 },
  Rau: { lat: 22.6396, lon: 75.8054 },
  'LIG Colony': { lat: 22.7351, lon: 75.8891 },
  'Geeta Bhawan': { lat: 22.7161, lon: 75.8819 },
  'Sudama Nagar': { lat: 22.6915, lon: 75.8331 },
};

export interface ChefMatchCandidate {
  chefId: string;
  fullName: string;
  locality: IndoreLocality;
  deliveryRadiusKm: number;
  cuisineSpecialties: Cuisine[];
  signatureDishes: string[];
  availableSlots: MealSlot[];
  availableDates: string[]; // YYYY-MM-DD or ['daily']
  remainingCapacity: number;
  isVerified: boolean;
  isActive: boolean;
}

export interface CravingMatchRequest {
  dishName: string;
  cuisine: Cuisine;
  quantity: number;
  requestedDate: string;
  mealSlot: MealSlot;
  deliveryLocality: IndoreLocality;
}

export interface ChefMatchResult {
  chefId: string;
  fullName: string;
  locality: IndoreLocality;
  distanceKm: number;
  score: number;
  maxPossibleScore: number;
  scoringMethod: 'deterministic_weighted_scoring';
  breakdown: {
    cuisineExpertiseScore: number;
    signatureDishScore: number;
    proximityScore: number;
    slotAndDateScore: number;
    capacityScore: number;
  };
  eligible: boolean;
  ineligibleReason?: string;
}

export function haversineKm(
  a: { lat: number; lon: number },
  b: { lat: number; lon: number },
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const sinLat = Math.sin(dLat / 2);
  const sinLon = Math.sin(dLon / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLon * sinLon;
  return Number((2 * R * Math.asin(Math.sqrt(h))).toFixed(2));
}

/**
 * Transparent weighted scoring formula for Make My Craving chef matching.
 * Explicitly deterministic rule-based scoring — NOT a trained ML model.
 */
export function matchChefsForCraving(
  chefs: ChefMatchCandidate[],
  request: CravingMatchRequest,
): ChefMatchResult[] {
  const targetCoords = LOCALITY_COORDS[request.deliveryLocality];
  const requestedDishLower = request.dishName.trim().toLowerCase();

  const results: ChefMatchResult[] = chefs.map((chef) => {
    const chefCoords = LOCALITY_COORDS[chef.locality];
    const distanceKm = haversineKm(chefCoords, targetCoords);

    const reasons: string[] = [];
    if (!chef.isVerified) reasons.push('Chef not yet admin-verified');
    if (!chef.isActive) reasons.push('Kitchen currently paused');
    if (distanceKm > chef.deliveryRadiusKm) {
      reasons.push(
        `Outside delivery radius (${distanceKm} km > ${chef.deliveryRadiusKm} km)`,
      );
    }
    if (!chef.availableSlots.includes(request.mealSlot)) {
      reasons.push(`Does not serve ${request.mealSlot} slot`);
    }
    if (
      !chef.availableDates.includes('daily') &&
      !chef.availableDates.includes(request.requestedDate)
    ) {
      reasons.push(`Unavailable on ${request.requestedDate}`);
    }
    if (chef.remainingCapacity < request.quantity) {
      reasons.push(
        `Insufficient capacity (${chef.remainingCapacity} < ${request.quantity})`,
      );
    }

    const cuisineExpertiseScore = chef.cuisineSpecialties.includes(
      request.cuisine,
    )
      ? 30
      : 0;

    const signatureMatch = chef.signatureDishes.some((sig) => {
      const s = sig.toLowerCase();
      return (
        s.includes(requestedDishLower) ||
        requestedDishLower.includes(s) ||
        requestedDishLower
          .split(/\s+/)
          .some((token) => token.length >= 4 && s.includes(token))
      );
    });
    const signatureDishScore = signatureMatch ? 20 : 0;

    const proximityScore =
      distanceKm <= chef.deliveryRadiusKm
        ? Number(
            (
              20 *
              (1 - distanceKm / Math.max(1, chef.deliveryRadiusKm + 1))
            ).toFixed(1),
          )
        : 0;

    const slotAndDateScore =
      chef.availableSlots.includes(request.mealSlot) &&
      (chef.availableDates.includes('daily') ||
        chef.availableDates.includes(request.requestedDate))
        ? 15
        : 0;

    const capacityScore =
      chef.remainingCapacity >= request.quantity
        ? Math.min(
            15,
            Number(
              (
                10 +
                5 *
                  Math.min(
                    1,
                    (chef.remainingCapacity - request.quantity) / 10,
                  )
              ).toFixed(1),
            ),
          )
        : 0;

    const eligible = reasons.length === 0;
    const totalScore = eligible
      ? Number(
          (
            cuisineExpertiseScore +
            signatureDishScore +
            proximityScore +
            slotAndDateScore +
            capacityScore
          ).toFixed(1),
        )
      : 0;

    return {
      chefId: chef.chefId,
      fullName: chef.fullName,
      locality: chef.locality,
      distanceKm,
      score: totalScore,
      maxPossibleScore: 100,
      scoringMethod: 'deterministic_weighted_scoring',
      breakdown: {
        cuisineExpertiseScore,
        signatureDishScore,
        proximityScore,
        slotAndDateScore,
        capacityScore,
      },
      eligible,
      ineligibleReason: eligible ? undefined : reasons.join('; '),
    };
  });

  return results.sort((a, b) => {
    if (a.eligible !== b.eligible) return a.eligible ? -1 : 1;
    return b.score - a.score;
  });
}
