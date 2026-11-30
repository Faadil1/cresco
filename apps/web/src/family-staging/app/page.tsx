import { FamilyOnlyHome } from "@/components/family-only-home";

// F16: the canonical "/" page renders FamilyOnlyHome in every Family-only build. The staging
// tree renders it directly, so the canonical welcome page (and its links) is not compiled in.
export default function FamilyStagingHome() {
  return <FamilyOnlyHome />;
}
