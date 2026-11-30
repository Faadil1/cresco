import { CrescoMark } from "./illustrations/objects";
import { cn } from "./ui/primitives";

/**
 * The Cresco wordmark. Kept in its own module (F16 isolation) so Family-only pages can show it
 * without importing the canonical app shell, which depends on the canonical store and backend
 * client. Markup is unchanged; `@/components/shell` re-exports it for the canonical app.
 */
export function Wordmark({ className, size = "md" }: { className?: string; size?: "sm" | "md" | "lg" }) {
  const dims = { sm: "size-7", md: "size-8", lg: "size-11" }[size];
  const text = { sm: "text-[19px]", md: "text-[22px]", lg: "text-[31px]" }[size];
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <CrescoMark className={dims} />
      <span className={cn("font-sans font-extrabold uppercase leading-none tracking-[0.13em] text-navy-strong", text)}>Cresco</span>
    </span>
  );
}
