// The public pages (/welcome, /privacy, /terms; "/" rewrites to /welcome when signed out). The home page follows the
// visitor's theme; the two legal stand-ins still carry the earlier marketing styles until they are rebuilt.
export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return children;
}
