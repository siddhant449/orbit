import type { ReactNode } from "react";
import { Spot } from "@/components/art/spot";
import { BRIDGE, bridgeLines, type Stroke } from "./bridge-lines";

const { under, deck, over } = bridgeLines();

function Lines({ of }: { of: Stroke[] }) {
  return of.map((l, i) => <path key={i} d={l.d} strokeWidth={l.w} opacity={l.o} />);
}

/**
 * What joins the trouble above (posts that all read the same) to the answer below (the same idea in your own voice): a
 * wooden bridge, sketched in pen over a wash of water, that winds down the open side of the page from one to the
 * other, with a note written in its bend. It is drawn from the far end to the near one as it comes into view, and a
 * rowing boat crosses the water beside it as the page is scrolled. On a narrow screen it is a smaller drawing between
 * the two parts.
 */
export function Bridge({ children }: { children: ReactNode }) {
  return (
    <div className="bridge" data-reveal>
      <div aria-hidden="true" className="bridge__art">
        <span className="bridge__water bridge__water--far" />
        <span className="bridge__water bridge__water--near" />
        <svg viewBox={`0 0 ${BRIDGE.w} ${BRIDGE.h}`} className="bridge__lines">
          {/* A pen is never quite steady: every line is nudged a little off true. */}
          <filter id="bridge-hand" x="-5%" y="-5%" width="110%" height="110%">
            <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="4" result="n" />
            <feDisplacementMap in="SourceGraphic" in2="n" scale="2.6" xChannelSelector="R" yChannelSelector="G" />
          </filter>
          <g filter="url(#bridge-hand)">
            <Lines of={under} />
            <path d={deck} className="bridge__deck" />
            <path d={deck} className="bridge__boards" />
            <Lines of={over} />
          </g>
        </svg>
        <div className="bridge__boat">
          <div className="voyage-bob">
            <Spot name="rowers" width="100%" reveal={false} drift={36} strength={1} />
          </div>
        </div>
      </div>
      <p className="bridge__note type-hand">{children}</p>
    </div>
  );
}
