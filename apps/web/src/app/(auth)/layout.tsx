import { Bricolage_Grotesque } from "next/font/google";

// Sign-in and sign-up keep the earlier Orbit look: its display face is loaded here and `data-look="classic"` restores its
// colours and type metrics (packages/ui/src/tokens.css). Everything else in the product uses the engraved look.
const classicDisplay = Bricolage_Grotesque({ subsets: ["latin"], axes: ["opsz", "wdth"], variable: "--font-display-face", display: "swap" });

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div data-look="classic" className={classicDisplay.variable}>
      {children}
    </div>
  );
}
