import type { UserPlan } from '../contracts/user-plan.type';

export const DEFAULT_USER_PLAN: UserPlan = 'free';

export function resolvePlanOnCreate(plan?: UserPlan): UserPlan {
  return plan ?? DEFAULT_USER_PLAN;
}
