import React from 'react';

interface CrookedLineProps {
  variant?: 'dashed' | 'solid' | 'double';
  className?: string;
  seed?: number;
  color?: string;
  opacity?: number;
}

/**
 * CrookedLine: Replaces rigid digital browser borders with naturally crooked,
 * slightly uneven thermal pin-matrix ink lines on POS paper.
 */
export const CrookedLine: React.FC<CrookedLineProps> = ({
  variant = 'dashed',
  className = 'my-1.5',
  seed = 1,
  color = '#2d3034',
  opacity = 0.82,
}) => {
  // Generate pseudo-random organic control points based on seed
  const s = (n: number) => {
    const x = Math.sin(seed * 997 + n * 13) * 10000;
    return x - Math.floor(x);
  };

  const yMid1 = 1.5 + (s(1) - 0.5) * 1.1;
  const yMid2 = 1.5 + (s(2) - 0.5) * 0.9;
  const yEnd = 1.5 + (s(3) - 0.5) * 0.7;

  if (variant === 'double') {
    const y2Mid1 = 4.5 + (s(4) - 0.5) * 1.0;
    const y2Mid2 = 4.5 + (s(5) - 0.5) * 0.8;
    const y2End = 4.5 + (s(6) - 0.5) * 0.7;

    return (
      <div className={`w-full overflow-hidden select-none pointer-events-none ${className}`} style={{ opacity }}>
        <svg
          viewBox="0 0 300 6"
          preserveAspectRatio="none"
          className="w-full h-[6px] block"
          style={{ mixBlendMode: 'multiply' }}
        >
          {/* Top Line */}
          <path
            d={`M 0,1.5 Q 75,${yMid1.toFixed(2)} 150,1.6 T 225,${yMid2.toFixed(2)} T 300,${yEnd.toFixed(2)}`}
            stroke={color}
            strokeWidth="1.2"
            fill="none"
            strokeLinecap="round"
          />
          {/* Bottom Line */}
          <path
            d={`M 0,4.5 Q 80,${y2Mid1.toFixed(2)} 150,4.4 T 230,${y2Mid2.toFixed(2)} T 300,${y2End.toFixed(2)}`}
            stroke={color}
            strokeWidth="1.2"
            fill="none"
            strokeLinecap="round"
          />
        </svg>
      </div>
    );
  }

  if (variant === 'solid') {
    return (
      <div className={`w-full overflow-hidden select-none pointer-events-none ${className}`} style={{ opacity }}>
        <svg
          viewBox="0 0 300 3.5"
          preserveAspectRatio="none"
          className="w-full h-[3.5px] block"
          style={{ mixBlendMode: 'multiply' }}
        >
          <path
            d={`M 0,1.8 Q 70,${yMid1.toFixed(2)} 145,1.7 T 220,${yMid2.toFixed(2)} T 300,${yEnd.toFixed(2)}`}
            stroke={color}
            strokeWidth="1.3"
            fill="none"
            strokeLinecap="round"
          />
        </svg>
      </div>
    );
  }

  // Default: Organic Clean Thermal Divider (no dotted artifacts)
  return (
    <div className={`w-full overflow-hidden select-none pointer-events-none ${className}`} style={{ opacity }}>
      <svg
        viewBox="0 0 300 3"
        preserveAspectRatio="none"
        className="w-full h-[3px] block"
        style={{ mixBlendMode: 'multiply' }}
      >
        <path
          d={`M 0,1.5 Q 65,${yMid1.toFixed(2)} 140,1.6 T 225,${yMid2.toFixed(2)} T 300,${yEnd.toFixed(2)}`}
          stroke={color}
          strokeWidth="1.15"
          fill="none"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
};
