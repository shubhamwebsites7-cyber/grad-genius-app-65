// Free users may only add High priority tasks; Medium/Low are Pro-only.
export const isPriorityLocked = (priority: 'high' | 'medium' | 'low', isPro: boolean) => !isPro && priority !== 'high';
