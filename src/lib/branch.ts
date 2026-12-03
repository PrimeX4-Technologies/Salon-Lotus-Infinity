import type { Branch, BusinessOverview } from "../api/types";

/**
 * The branch used for booking calls. The customer never chooses it: the primary
 * bookable branch is used, falling back to the first bookable branch.
 */
export const pickDefaultBranch = (
  overview?: BusinessOverview,
): Branch | undefined => {
  const bookable =
    overview?.branches.filter((branch) => branch.bookingsEnabled) ?? [];
  const primaryId = overview?.settings?.primaryBranchId;
  return (
    bookable.find((branch) => branch._id === primaryId) ??
    bookable.find((branch) => branch.isPrimary) ??
    bookable[0]
  );
};
