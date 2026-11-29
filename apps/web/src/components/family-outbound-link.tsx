import type { ReactNode } from "react";
import { ExternalLink } from "lucide-react";
import { FAMILY_PILOT_BUILD } from "@/lib/family-pilot-mode";

/**
 * A link to a source outside Cresco. In normal builds it opens in a new tab.
 * In the supervised pilot build (re-audit follow-up) it is plain text, so a
 * child cannot leave the supervised session: the facilitator can show the
 * source separately if needed.
 */
export function OutboundLink({ href, label, pilotLabel, className = "", children }: {
  href: string; label?: string; pilotLabel?: string; className?: string; children?: ReactNode;
}) {
  if (FAMILY_PILOT_BUILD) {
    return (
      <span className="text-[13px] font-semibold text-ink-2" data-testid="pilot-source-text">
        {pilotLabel ?? children ?? label} (not opened in this supervised session)
      </span>
    );
  }
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
      {children ?? label} (opens outside Cresco) <ExternalLink aria-hidden className="inline size-3"/>
    </a>
  );
}
