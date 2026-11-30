import { FamilyOnlyHome } from "@/components/family-only-home";
import { FamilyBetaNotice } from "@/components/family-beta-notice";

// Public beta landing: the Family home with the beta disclosure above it (the public entry point).
export default function FamilyBetaHome() {
  return (
    <>
      <FamilyBetaNotice placement="top" />
      <FamilyOnlyHome />
    </>
  );
}
