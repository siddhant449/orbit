import Link from "next/link";
import { cn } from "@brandloop/ui";
import { BRAND } from "@/lib/brand";

/**
 * The mark, in line and wash: a light tower standing in the water, drawn with a pen, over a round wash of ink where
 * its light falls. A seamark is what a sailor steers by. Takes the colour of the text around it.
 */
export function Mark({ size = 30, className }: { size?: number; className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 40 40" width={size} height={size} className={cn("shrink-0", className)} fill="none">
      {/* The wash: two loose pools of the same ink, darker where they overlap. */}
      <path className="brand-wash" fill="currentColor" opacity="0.2" d="M21.3 2.600c6.900-.900 12.900 3.300 14.100 9.700 1.300 6.900-3.200 13-10.200 14.300-6.800 1.200-13.100-2.800-14.600-9.200C9.100 10.600 13.900 3.600 21.300 2.600Z" />
      <path className="brand-wash" fill="currentColor" opacity="0.16" d="M24.800 6.300c4.700.700 8.100 4.600 7.800 9.100-.400 4.900-4.700 8.300-9.800 7.800-4.700-.500-8-4.300-7.600-8.800.400-5 4.600-8.800 9.600-8.100Z" />
      <g stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round">
        {/* Tower, gallery, lantern and cap. */}
        <path d="M16.900 33.200c.500-5.900.900-11.700 1.300-17.400M23.600 15.800c.500 5.800 1 11.600 1.500 17.400" />
        <path d="M16.600 15.700c2.900-.200 5.700-.200 8.600 0" />
        <path d="M18.500 15.400c-.100-1.500-.100-3 0-4.500 1.600-.100 3.200-.100 4.800 0 .100 1.500.100 3 0 4.500" />
        <path d="M17.700 10.900c1.100-1.200 2.100-2.400 3.200-3.700 1.100 1.200 2.200 2.400 3.300 3.700" />
        <path d="M20.900 7.100V5.300" />
        <path d="M17.700 21.700c2.100-.100 4.300-.100 6.400.100M17.300 27.200c2.400-.100 4.800-.100 7.200.100" strokeWidth="1.15" />
        {/* The water. */}
        <path d="M5.600 34.300c2.300-1.200 4.400-1.200 6.500-.100 2.200 1.100 4.300 1.200 6.500.100M23.400 34.300c2.200 1.100 4.300 1.100 6.500 0 1.600-.800 3.100-1 4.700-.600" />
        <path d="M10.200 37.400c1.700-.700 3.300-.700 5 0M26.300 37.400c1.500-.600 3-.600 4.500 0" strokeWidth="1.15" />
      </g>
    </svg>
  );
}

/** The mark and the name together, as a link home. */
export function Wordmark({ href = "/", size = 30, className }: { href?: string; size?: number; className?: string }) {
  return (
    <Link href={href} aria-label={`${BRAND} home`} className={cn("inline-flex items-center gap-2 rounded-pill text-text", className)}>
      <Mark size={size} className="text-accent-text" />
      <span className="type-wordmark">{BRAND}</span>
    </Link>
  );
}
