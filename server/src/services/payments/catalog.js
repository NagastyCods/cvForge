/**
 * Price list from the database, falling back to the shared defaults.
 */
import { Setting } from '../../models/Setting.js';
import { DEFAULT_PRICING } from '../../../../shared/pricing.js';

export async function getPricing() {
  const doc = await Setting.findOne({ key: 'pricing' }).lean();
  if (!doc?.value?.plans?.length) return structuredClone(DEFAULT_PRICING);
  return doc.value;
}

export function findPlan(pricing, planId) {
  return (pricing.plans || []).find((plan) => plan.id === planId && plan.active !== false) || null;
}
