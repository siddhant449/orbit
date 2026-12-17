/**
 * Line boil: the small shimmer of a drawing that is redrawn for every frame. One hidden filter, re-seeded about five
 * times a second; anything with the class `art-boil` wobbles as if it were drawn again each time. Render once per page.
 */
export function BoilFilter() {
  return (
    <svg aria-hidden="true" width="0" height="0" className="absolute">
      <filter id="art-boil" x="-10%" y="-10%" width="120%" height="120%">
        <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="1" result="n">
          <animate attributeName="seed" values="1;7;3;9;5" dur="1s" calcMode="discrete" repeatCount="indefinite" />
        </feTurbulence>
        <feDisplacementMap in="SourceGraphic" in2="n" scale="3.2" xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </svg>
  );
}
