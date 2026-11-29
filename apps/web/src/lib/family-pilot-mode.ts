/**
 * Supervised pilot configuration (re-audit N1). Set at build time only, by
 * `npm run build:family-pilot`, which sets NEXT_PUBLIC_CRESCO_FAMILY_PILOT=1.
 * In that build no third-party service can be reached from the app: the
 * optional third-party price chart is not offered at all, the only price source
 * is the facilitator's hypothetical practice price, and outside links are plain
 * text. Normal builds are unchanged.
 */
export const FAMILY_PILOT_BUILD = process.env.NEXT_PUBLIC_CRESCO_FAMILY_PILOT === "1";
export const isFamilyPilotBuild = () => FAMILY_PILOT_BUILD;
