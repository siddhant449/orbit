// The public pages (/welcome, /privacy, /terms; "/" rewrites to /welcome when signed out). They follow the visitor's
// theme and share the coast look in `app/coast.css`.
export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return children;
}
