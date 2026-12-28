import React from 'react';

export const NavCrestSvg: React.FC<{ width?: number; height?: number }> = ({ width = 136, height = 22 }) => (
  <svg className="crest-top" width={width} height={height} viewBox="0 0 160 26">
    <defs>
      <linearGradient id="navGoldGrad" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stopColor="transparent" />
        <stop offset="25%" stopColor="#f4c85b" />
        <stop offset="50%" stopColor="#fff4ce" />
        <stop offset="75%" stopColor="#f4c85b" />
        <stop offset="100%" stopColor="transparent" />
      </linearGradient>
    </defs>
    <path d="M8,16 Q42,14 66,7 Q80,1 94,7 Q118,14 152,16" fill="none" stroke="url(#navGoldGrad)" strokeWidth="1.6" />
    <path d="M35,16 Q60,12 80,4 Q100,12 125,16" fill="rgba(10,20,42,0.9)" stroke="#f4c85b" strokeWidth="1.1" />
    <polygon points="80,2 87,12 80,22 73,12" fill="var(--accent-glow)" stroke="#fff0b8" strokeWidth="1.2" />
  </svg>
);

export const ToranjCrestSvg: React.FC<{ width?: number; height?: number }> = ({ width = 110, height = 20 }) => (
  <svg className="crest-top" width={width} height={height} viewBox="0 0 120 22">
    <path d="M6,14 Q36,13 60,2 Q84,13 114,14" fill="rgba(8,14,28,0.92)" stroke="#f4c85b" strokeWidth="1.3" />
    <circle cx="60" cy="11" r="4.5" fill="var(--accent-glow)" stroke="#fff2c2" strokeWidth="1.2" />
    <circle cx="44" cy="12" r="2" fill="#f4c85b" />
    <circle cx="76" cy="12" r="2" fill="#f4c85b" />
  </svg>
);

export const MiniCrestSvg: React.FC = () => (
  <svg className="crest-top" width="90" height="18" viewBox="0 0 100 20">
    <path d="M8,14 Q34,12 50,3 Q66,12 92,14" fill="rgba(8,14,28,0.95)" stroke="#f4c85b" strokeWidth="1.2" />
    <polygon points="50,4 55,11 50,18 45,11" fill="var(--accent-glow)" />
  </svg>
);

export const BrandShamsehSvg: React.FC = () => (
  <svg width="22" height="22" viewBox="0 0 40 40">
    <circle cx="20" cy="20" r="15" fill="none" stroke="#f4c85b" strokeWidth="1.4" strokeDasharray="3 2" />
    <polygon points="20,4 24,16 36,20 24,24 20,36 16,24 4,20 16,16" fill="#f4c85b" />
    <circle cx="20" cy="20" r="4" fill="var(--accent-glow)" />
  </svg>
);

export const BellSvg: React.FC = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#f4c85b" strokeWidth="2">
    <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
    <path d="M13.73 21a2 2 0 0 1-3.46 0" />
  </svg>
);

export const CornerFiligreeSvg: React.FC<{ side: 'right' | 'left' }> = ({ side }) => (
  <svg
    className="hero-corner-svg"
    style={{
      [side]: 10,
      transform: side === 'left' ? 'scaleX(-1)' : undefined
    }}
    viewBox="0 0 60 60"
  >
    <path d="M56,4 L18,4 Q4,4 4,18 L4,56" fill="none" stroke="#f4c85b" strokeWidth="1.4" />
    <path d="M50,10 Q28,10 20,20 Q10,28 10,50" fill="none" stroke="#f4c85b" strokeWidth="1" strokeDasharray="2 2" />
    <circle cx="14" cy="14" r="3.5" fill="var(--accent-glow)" stroke="#fff0bc" strokeWidth="1" />
  </svg>
);

export const SimurghCoin3DSvg: React.FC = () => (
  <div className="float-coin hide-sm">
    <svg width="96" height="96" viewBox="0 0 120 120">
      <defs>
        <radialGradient id="coinMetal3D" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#fff9db" />
          <stop offset="30%" stopColor="#f7ce63" />
          <stop offset="68%" stopColor="#c6851c" />
          <stop offset="100%" stopColor="#5e3606" />
        </radialGradient>
        <radialGradient id="coinInner3D" cx="50%" cy="45%" r="55%">
          <stop offset="0%" stopColor="#f9d876" />
          <stop offset="60%" stopColor="#a86812" />
          <stop offset="100%" stopColor="#4d2a04" />
        </radialGradient>
      </defs>
      <circle cx="63" cy="64" r="52" fill="#472704" />
      <circle cx="60" cy="60" r="52" fill="url(#coinMetal3D)" stroke="#fff3c4" strokeWidth="2" />
      <circle cx="60" cy="60" r="44" fill="url(#coinInner3D)" stroke="#fde69b" strokeWidth="2.5" strokeDasharray="3 4" />
      <circle cx="60" cy="60" r="38" fill="none" stroke="#ffefc0" strokeWidth="1" />
      <g fill="#ffe9a6" stroke="#7d4a08" strokeWidth="0.9">
        <path d="M60,28 C64,36 66,44 60,52 C54,44 56,36 60,28 Z" />
        <path d="M60,52 C74,40 88,36 94,42 C85,48 76,56 62,59 Z" />
        <path d="M60,52 C46,40 32,36 26,42 C35,48 44,56 58,59 Z" />
        <path d="M60,58 C76,54 88,58 92,66 C81,66 72,66 62,65 Z" />
        <path d="M60,58 C44,54 32,58 28,66 C39,66 48,66 58,65 Z" />
        <path d="M60,64 L68,86 L60,79 L52,86 Z" />
        <circle cx="60" cy="54" r="6" fill="#fff6d4" />
      </g>
      <path d="M24,38 Q48,14 82,22" fill="none" stroke="rgba(255,255,255,0.68)" strokeWidth="3" strokeLinecap="round" />
    </svg>
  </div>
);

export const FarrahGem3DSvg: React.FC = () => (
  <div className="float-gem hide-sm">
    <svg width="78" height="84" viewBox="0 0 90 98">
      <defs>
        <linearGradient id="gemFaceA" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="var(--gem-1)" />
          <stop offset="55%" stopColor="var(--gem-2)" />
          <stop offset="100%" stopColor="var(--gem-3)" />
        </linearGradient>
        <linearGradient id="gemFaceB" x1="1" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.85" />
          <stop offset="40%" stopColor="var(--gem-1)" stopOpacity="0.45" />
          <stop offset="100%" stopColor="var(--gem-3)" stopOpacity="0.9" />
        </linearGradient>
      </defs>
      <path d="M16,38 L45,10 L74,38 L66,78 L45,92 L24,78 Z" fill="none" stroke="#f4c85b" strokeWidth="4" />
      <path d="M10,36 Q24,22 45,6 Q66,22 80,36" fill="none" stroke="#fff0b8" strokeWidth="2" />
      <polygon points="45,12 72,38 62,78 45,89 28,78 18,38" fill="url(#gemFaceA)" stroke="#fff4cc" strokeWidth="1.3" />
      <polygon points="45,12 60,39 45,66 30,39" fill="url(#gemFaceB)" />
      <polygon points="45,12 72,38 60,39" fill="#ffffff" opacity="0.35" />
      <polygon points="45,66 62,78 45,89 28,78" fill="var(--gem-3)" opacity="0.65" />
      <path d="M58,25 L60,18 L62,25 L69,27 L62,29 L60,36 L58,29 L51,27 Z" fill="#ffffff" />
    </svg>
  </div>
);

export const WingedCrestSvg: React.FC = () => (
  <svg width="36" height="36" viewBox="0 0 48 48">
    <path d="M4,22 Q14,14 24,20 Q34,14 44,22 Q34,27 24,24 Q14,27 4,22 Z" fill="#f4c85b" />
    <polygon points="24,6 31,20 24,38 17,20" fill="var(--gem-2)" stroke="#fff3c2" strokeWidth="1.5" />
    <circle cx="24" cy="20" r="4" fill="#fff8d6" />
  </svg>
);

export const MiniCoinSvg: React.FC = () => (
  <svg width="20" height="20" viewBox="0 0 32 32">
    <circle cx="16" cy="16" r="13" fill="#f4c85b" stroke="#fff4cc" strokeWidth="1.5" />
    <polygon points="16,6 19,13 26,16 19,19 16,26 13,19 6,16 13,13" fill="#8a5409" />
  </svg>
);

export const MiniGemSvg: React.FC = () => (
  <svg width="20" height="20" viewBox="0 0 32 32">
    <polygon points="16,3 27,12 22,28 10,28 5,12" fill="var(--gem-2)" stroke="var(--gem-1)" strokeWidth="1.5" />
    <polygon points="16,3 21,12 16,27 11,12" fill="var(--gem-1)" opacity="0.65" />
  </svg>
);

export const WeeklyFarrahChartSvg: React.FC = () => (
  <div>
    <svg viewBox="0 0 260 115" style={{ width: '100%', height: 112, overflow: 'visible' }}>
      <defs>
        <linearGradient id="chartAreaGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--accent-glow)" stopOpacity="0.38" />
          <stop offset="100%" stopColor="var(--accent-glow)" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="chartLineGrad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="var(--gold)" />
          <stop offset="100%" stopColor="var(--accent-glow)" />
        </linearGradient>
      </defs>
      <line x1="10" y1="28" x2="250" y2="28" stroke="rgba(255,255,255,0.06)" strokeDasharray="3 3" />
      <line x1="10" y1="62" x2="250" y2="62" stroke="rgba(255,255,255,0.06)" strokeDasharray="3 3" />
      <line x1="10" y1="94" x2="250" y2="94" stroke="rgba(255,255,255,0.08)" />
      <path
        d="M16,84 C45,82 55,64 86,66 C115,68 128,44 156,52 C182,58 198,26 218,24 C232,23 242,40 248,46 L248,94 L16,94 Z"
        fill="url(#chartAreaGrad)"
      />
      <path
        d="M16,84 C45,82 55,64 86,66 C115,68 128,44 156,52 C182,58 198,26 218,24 C232,23 242,40 248,46"
        fill="none"
        stroke="url(#chartLineGrad)"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <line x1="218" y1="24" x2="218" y2="94" stroke="var(--accent-glow)" strokeWidth="1.2" strokeDasharray="3 3" />
      <circle cx="86" cy="66" r="3.5" fill="#091122" stroke="var(--gold)" strokeWidth="2" />
      <circle cx="156" cy="52" r="3.5" fill="#091122" stroke="var(--gold)" strokeWidth="2" />
      <circle cx="218" cy="24" r="6" fill="var(--accent-glow)" stroke="#fff" strokeWidth="2" />
      <text x="218" y="12" textAnchor="middle" fill="#fff4cf" fontSize="11" fontWeight="800">
        ۵٬۴۸۰ فَرّه
      </text>
    </svg>
    <div className="flex-between" style={{ padding: '0 8px', fontSize: 11, color: '#94a3b8', marginTop: 4 }}>
      <span>ش</span>
      <span>ی</span>
      <span>د</span>
      <span>س</span>
      <span>چ</span>
      <span style={{ color: 'var(--accent-glow)', fontWeight: 900 }}>پ</span>
      <span>ج</span>
    </div>
  </div>
);

export const BoltSvg: React.FC = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="var(--accent-glow)">
    <path d="M13 2L3 14h8l-1 8 10-12h-8l1-8z" />
  </svg>
);
