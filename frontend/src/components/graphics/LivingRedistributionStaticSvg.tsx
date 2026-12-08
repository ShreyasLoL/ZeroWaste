import type { NetworkLayoutVariant } from './networkEngine';

/**
 * Crisp static SVG composition preserving the exact Living Redistribution Network
 * visual grammar for `prefers-reduced-motion` or canvas fallback.
 */
export function LivingRedistributionStaticSvg({
  layoutVariant = 'hero',
  className,
}: {
  layoutVariant?: NetworkLayoutVariant;
  className?: string;
}) {
  const isHero = layoutVariant === 'hero';
  const shift = isHero ? 0 : -140;

  return (
    <svg
      viewBox="0 0 1200 720"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      className={className}
    >
      <g transform={`translate(${shift}, 0)`}>
        {/* Topographic limestone & dusty rose contours */}
        <ellipse
          cx="700"
          cy="260"
          rx="210"
          ry="165"
          fill="none"
          stroke="#CFC4BB"
          strokeOpacity="0.48"
          strokeWidth="1.2"
        />
        <ellipse
          cx="700"
          cy="260"
          rx="145"
          ry="112"
          fill="none"
          stroke="#CFC4BB"
          strokeOpacity="0.6"
          strokeWidth="1"
        />
        <ellipse
          cx="980"
          cy="430"
          rx="230"
          ry="180"
          fill="none"
          stroke="#C4A4AA"
          strokeOpacity="0.35"
          strokeWidth="1.2"
        />
        <ellipse
          cx="980"
          cy="430"
          rx="155"
          ry="120"
          fill="none"
          stroke="#C4A4AA"
          strokeOpacity="0.45"
          strokeWidth="1"
        />

        {/* Organic spline routes */}
        <g fill="none" strokeLinecap="round">
          <path d="M560 130 C645 140, 705 200, 775 215" stroke="#C4A4AA" strokeWidth="1.4" strokeOpacity="0.7" />
          <path d="M635 250 C695 245, 725 225, 775 215" stroke="#CFC4BB" strokeWidth="1.1" />
          <path d="M540 390 C635 375, 705 385, 795 375" stroke="#C4A4AA" strokeWidth="1.4" strokeOpacity="0.7" />
          <path d="M620 530 C690 500, 740 495, 815 520" stroke="#C4A4AA" strokeWidth="1.4" strokeOpacity="0.7" />
          <path d="M775 215 C860 195, 920 140, 1015 125" stroke="#C4A4AA" strokeWidth="1.4" strokeOpacity="0.75" />
          <path d="M775 215 C885 235, 965 230, 1085 235" stroke="#C4A4AA" strokeWidth="1.3" strokeOpacity="0.65" />
          <path d="M795 375 C880 335, 945 360, 1025 365" stroke="#C4A4AA" strokeWidth="1.4" strokeOpacity="0.75" />
          <path d="M795 375 C895 425, 995 450, 1105 480" stroke="#CFC4BB" strokeWidth="1.2" />
          <path d="M815 520 C895 550, 945 570, 995 595" stroke="#C4A4AA" strokeWidth="1.4" strokeOpacity="0.7" />
          <path d="M815 520 C915 535, 1005 585, 1095 625" stroke="#C4A4AA" strokeWidth="1.3" strokeOpacity="0.65" />
        </g>

        {/* Static directional flow markers */}
        <g>
          <circle cx="668" cy="175" r="3" fill="#702D3D" />
          <circle cx="655" cy="170" r="2.2" fill="#C4A4AA" />
          <circle cx="905" cy="170" r="3" fill="#702D3D" />
          <circle cx="892" cy="174" r="2" fill="#C4A4AA" />
          <circle cx="688" cy="380" r="3" fill="#702D3D" />
          <circle cx="920" cy="356" r="3" fill="#702D3D" />
          <circle cx="935" cy="560" r="3" fill="#C4A4AA" />
        </g>

        {/* Donor source nodes */}
        <g>
          <circle cx="560" cy="130" r="6" fill="#702D3D" stroke="#FAF7F2" strokeWidth="2" />
          <circle cx="635" cy="250" r="5.5" fill="#702D3D" stroke="#FAF7F2" strokeWidth="2" />
          <circle cx="540" cy="390" r="6" fill="#702D3D" stroke="#FAF7F2" strokeWidth="2" />
          <circle cx="620" cy="530" r="5.5" fill="#702D3D" stroke="#FAF7F2" strokeWidth="2" />
        </g>

        {/* Convergence hubs */}
        <g fill="#FAF7F2" stroke="#675759" strokeWidth="1.5">
          <circle cx="775" cy="215" r="4" />
          <circle cx="795" cy="375" r="4" />
          <circle cx="815" cy="520" r="4" />
        </g>

        {/* Recipient NGO nodes */}
        <g fill="#FAF7F2" stroke="#702D3D" strokeWidth="2">
          <circle cx="1015" cy="125" r="5.5" />
          <circle cx="1085" cy="235" r="5" />
          <circle cx="1025" cy="365" r="5.5" />
          <circle cx="1105" cy="480" r="5" />
          <circle cx="995" cy="595" r="5.5" />
          <circle cx="1095" cy="625" r="5" />
        </g>
      </g>
    </svg>
  );
}
