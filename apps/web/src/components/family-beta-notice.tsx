import Link from "next/link";

/**
 * Public beta only (src/family-beta). The beta, simulation and privacy disclosure.
 * - "top": above the landing page (the public entry point).
 * - "end": after every page's content, clear of the fixed phone navigation, so the frozen
 *   first-screen layout of the product pages is unchanged.
 * Plain markup: no state, no storage, no script of its own.
 */
export function FamilyBetaNotice({ placement = "end" }: { placement?: "top" | "end" }) {
  const top = placement === "top";
  return (
    <div
      role="note"
      aria-label="Public beta notice"
      data-testid={top ? "beta-notice-top" : "beta-notice"}
      className={top
        ? "border-b border-line-soft bg-yellow-soft px-4 py-2 text-center text-[13px] leading-snug text-navy-strong"
        : "pb-nav border-t border-line-soft bg-yellow-soft px-4 pt-3 text-center text-[12px] leading-snug text-navy-strong"}
    >
      <strong>Public beta</strong> · An educational simulation with pretend money and invented prices · The Parent view is simulated, not a real
      parent sign-in · No accounts, no tracking, nothing saved after you close the tab ·{" "}
      <Link href="/beta" className="font-semibold underline underline-offset-2">About this beta</Link>
    </div>
  );
}
