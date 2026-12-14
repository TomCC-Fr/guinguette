// Guirlande lumineuse décorative (SVG), qui scintille doucement.
// Purement décorative : ignorée par les lecteurs d'écran.

const BULBS = 13;

export default function Guirlande({ className = "" }: { className?: string }) {
  // Courbe en « sourire » d'un bord à l'autre
  const width = 1200;
  const sag = 46;
  const y = (x: number) => 8 + sag * (1 - Math.pow((2 * x) / width - 1, 2));

  const colors = [
    "oklch(0.88 0.14 85)",  // jaune chaud
    "oklch(0.80 0.13 60)",  // orangé
    "oklch(0.92 0.08 95)",  // blanc chaud
  ];

  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${width} 80`}
      preserveAspectRatio="none"
      className={`pointer-events-none w-full h-12 md:h-16 ${className}`}
    >
      <path
        d={`M0 8 Q ${width / 2} ${8 + sag * 2} ${width} 8`}
        fill="none"
        stroke="rgba(30,25,20,0.55)"
        strokeWidth="1.5"
        vectorEffect="non-scaling-stroke"
      />
      {Array.from({ length: BULBS }).map((_, i) => {
        const x = ((i + 0.5) * width) / BULBS;
        const color = colors[i % colors.length];
        return (
          <g key={i} className="guirlande-bulb" style={{ animationDelay: `${(i % 5) * 0.6}s` }}>
            <line x1={x} y1={y(x)} x2={x} y2={y(x) + 8} stroke="rgba(30,25,20,0.55)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
            <ellipse cx={x} cy={y(x) + 15} rx="5" ry="7" fill={color} />
            <ellipse cx={x} cy={y(x) + 15} rx="14" ry="14" fill={color} opacity="0.25" />
          </g>
        );
      })}
    </svg>
  );
}
