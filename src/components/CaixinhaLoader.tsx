import { useId } from 'react';

interface CaixinhaLoaderProps {
  message?: string;
  subtitle?: string;
  size?: 'sm' | 'md' | 'lg';
  fullScreen?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: 'w-16 h-16',
  md: 'w-28 h-28',
  lg: 'w-36 h-36',
} as const;

export function CaixinhaLoader({
  message = 'Carregando...',
  subtitle,
  size = 'md',
  fullScreen = false,
  className = '',
}: CaixinhaLoaderProps) {
  const uid = useId().replace(/:/g, '');
  const topGradId = `${uid}-top`;
  const leftGradId = `${uid}-left`;
  const rightGradId = `${uid}-right`;
  const billGradId = `${uid}-bill`;
  const coinGradId = `${uid}-coin`;
  const trailGradId = `${uid}-trail`;
  const slotClipId = `${uid}-clip`;

  const wrapperClass = fullScreen
    ? 'min-h-screen flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-950 px-6'
    : 'flex flex-col items-center justify-center py-10 px-4';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`${wrapperClass} ${className}`.trim()}
    >
      <div className="relative flex items-center justify-center">
        <svg
          viewBox="0 0 180 180"
          className={`${SIZE_MAP[size]} select-none overflow-visible`}
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={topGradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#35a3a5" />
              <stop offset="100%" stopColor="#166a6e" />
            </linearGradient>
            <linearGradient id={leftGradId} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#1f7f83" />
              <stop offset="100%" stopColor="#114f54" />
            </linearGradient>
            <linearGradient id={rightGradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#125b60" />
              <stop offset="100%" stopColor="#0a393d" />
            </linearGradient>
            <linearGradient id={billGradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#6ee7b7" />
              <stop offset="50%" stopColor="#34d399" />
              <stop offset="100%" stopColor="#16a34a" />
            </linearGradient>
            <linearGradient id={coinGradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#bbf7d0" />
              <stop offset="55%" stopColor="#4ade80" />
              <stop offset="100%" stopColor="#15803d" />
            </linearGradient>
            <linearGradient id={trailGradId} x1="100%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#86efac" stopOpacity="0" />
              <stop offset="45%" stopColor="#4ade80" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#22c55e" stopOpacity="0.1" />
            </linearGradient>
            {/* Corta exatamente na borda frontal da fenda do cofre */}
            <clipPath id={slotClipId}>
              <polygon points="36,-10 176,-10 176,120 112,104 104,108 68,91 36,76" />
            </clipPath>
          </defs>

          {/* Sombra no chão */}
          <ellipse
            cx="90"
            cy="162"
            rx="50"
            ry="11"
            className="fill-slate-900/15 dark:fill-black/45 cf-loader-shadow"
          />

          {/* Grupo do cofre com leve balanço rítmico */}
          <g className="cf-loader-safe">
            {/* Face esquerda (frente com porta) */}
            <path
              d="M 40 96 L 88 119 L 88 161 L 40 138 Z"
              fill={`url(#${leftGradId})`}
              stroke="#082e31"
              strokeWidth="3"
              strokeLinejoin="round"
            />

            {/* Face direita (lateral) */}
            <path
              d="M 88 119 L 140 96 L 140 138 L 88 161 Z"
              fill={`url(#${rightGradId})`}
              stroke="#082e31"
              strokeWidth="3"
              strokeLinejoin="round"
            />

            {/* Face superior */}
            <path
              d="M 90 73 L 140 96 L 88 119 L 40 96 Z"
              fill={`url(#${topGradId})`}
              stroke="#082e31"
              strokeWidth="3"
              strokeLinejoin="round"
            />

            {/* Brilho sutil nas arestas superiores */}
            <path
              d="M 44 96 L 90 76 L 135 96"
              fill="none"
              stroke="#99f6e4"
              strokeOpacity="0.45"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <line
              x1="44"
              y1="99"
              x2="86"
              y2="119"
              stroke="#99f6e4"
              strokeOpacity="0.3"
              strokeWidth="1.4"
              strokeLinecap="round"
            />

            {/* Abertura / fenda escura do cofre */}
            <polygon
              points="68,91 104,108 112,103 76,86"
              fill="#052124"
              stroke="#082e31"
              strokeWidth="2"
              strokeLinejoin="round"
            />

            {/* Porta do cofre */}
            <path
              d="M 47 107 L 81 123 L 81 151 L 47 135 Z"
              fill="#17696d"
              stroke="#082e31"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <path
              d="M 49 109.5 L 79 124"
              stroke="#5eead4"
              strokeOpacity="0.28"
              strokeWidth="1.3"
              strokeLinecap="round"
            />

            {/* Dobradiças */}
            <g transform="translate(47, 116) skewY(25)">
              <rect
                x="-2.5"
                y="-4"
                width="5"
                height="8"
                rx="1.5"
                fill="#2c8f92"
                stroke="#082e31"
                strokeWidth="1.6"
              />
            </g>
            <g transform="translate(47, 130) skewY(25)">
              <rect
                x="-2.5"
                y="-4"
                width="5"
                height="8"
                rx="1.5"
                fill="#2c8f92"
                stroke="#082e31"
                strokeWidth="1.6"
              />
            </g>

            {/* Mostrador giratório em perspectiva */}
            <g transform="translate(64.5, 130) skewY(25) scale(0.84, 1)">
              <circle cx="0" cy="0" r="10.5" fill="#0c4347" stroke="#082e31" strokeWidth="2" />
              <circle cx="0" cy="0" r="7.5" fill="#329d9f" stroke="#082e31" strokeWidth="1.5" />
              <circle cx="0" cy="0" r="3.4" fill="#0b3a3e" stroke="#99f6e4" strokeOpacity="0.45" strokeWidth="1" />
              <line x1="0" y1="-9" x2="0" y2="-6.5" stroke="#99f6e4" strokeWidth="1.2" />
              <line x1="0" y1="6.5" x2="0" y2="9" stroke="#99f6e4" strokeWidth="1.2" />
              <line x1="-9" y1="0" x2="-6.5" y2="0" stroke="#99f6e4" strokeWidth="1.2" />
              <line x1="6.5" y1="0" x2="9" y2="0" stroke="#99f6e4" strokeWidth="1.2" />
            </g>

            {/* Rebites sutis na lateral */}
            <circle cx="96" cy="127" r="1.6" fill="#082e31" />
            <circle cx="132" cy="111" r="1.6" fill="#082e31" />
            <circle cx="96" cy="151" r="1.6" fill="#082e31" />
            <circle cx="132" cy="134" r="1.6" fill="#082e31" />

            {/* Rebites na porta */}
            <circle cx="77" cy="125" r="1.3" fill="#082e31" />
            <circle cx="77" cy="146" r="1.3" fill="#082e31" />
          </g>

          {/* Dinheiro caindo com recorte exato na fenda */}
          <g clipPath={`url(#${slotClipId})`}>
            {/* Rastros de movimento leves */}
            <path
              d="M 140 12 Q 112 38 96 96"
              fill="none"
              stroke={`url(#${trailGradId})`}
              strokeWidth="4"
              strokeLinecap="round"
              className="cf-loader-trail"
            />
            <path
              d="M 122 6 Q 94 34 86 92"
              fill="none"
              stroke={`url(#${trailGradId})`}
              strokeWidth="2.5"
              strokeLinecap="round"
              className="cf-loader-trail cf-loader-trail-delay"
            />

            {/* Cédula 1 */}
            <g className="cf-loader-drop cf-loader-bill-1">
              <rect
                x="-13"
                y="-7.5"
                width="26"
                height="15"
                rx="2.5"
                fill={`url(#${billGradId})`}
                stroke="#064e3b"
                strokeWidth="1.8"
              />
              <rect
                x="-9.5"
                y="-4.5"
                width="19"
                height="9"
                rx="1.2"
                fill="none"
                stroke="#065f46"
                strokeOpacity="0.55"
                strokeWidth="1"
              />
              <circle cx="0" cy="0" r="3.4" fill="#bbf7d0" stroke="#065f46" strokeWidth="1" />
            </g>

            {/* Cédula 2 */}
            <g className="cf-loader-drop cf-loader-bill-2">
              <rect
                x="-12"
                y="-7"
                width="24"
                height="14"
                rx="2.2"
                fill={`url(#${billGradId})`}
                stroke="#064e3b"
                strokeWidth="1.8"
              />
              <circle cx="0" cy="0" r="3.1" fill="#bbf7d0" stroke="#065f46" strokeWidth="1" />
              <circle cx="-7" cy="0" r="1.2" fill="#065f46" fillOpacity="0.5" />
              <circle cx="7" cy="0" r="1.2" fill="#065f46" fillOpacity="0.5" />
            </g>

            {/* Moeda 1 ($) */}
            <g className="cf-loader-drop cf-loader-coin-1">
              <ellipse cx="0" cy="1.5" rx="7.5" ry="6.2" fill="#15803d" stroke="#064e3b" strokeWidth="1.5" />
              <ellipse cx="0" cy="0" rx="7.5" ry="6" fill={`url(#${coinGradId})`} stroke="#064e3b" strokeWidth="1.5" />
              <text
                x="0"
                y="2.6"
                textAnchor="middle"
                fontSize="7.5"
                fontWeight="800"
                fill="#064e3b"
                className="font-sans"
              >
                $
              </text>
            </g>

            {/* Moeda 2 (R$) */}
            <g className="cf-loader-drop cf-loader-coin-2">
              <ellipse cx="0" cy="1.4" rx="7" ry="5.8" fill="#15803d" stroke="#064e3b" strokeWidth="1.5" />
              <ellipse cx="0" cy="0" rx="7" ry="5.6" fill={`url(#${coinGradId})`} stroke="#064e3b" strokeWidth="1.5" />
              <text
                x="0"
                y="2.1"
                textAnchor="middle"
                fontSize="5.5"
                fontWeight="800"
                fill="#064e3b"
                className="font-sans"
              >
                R$
              </text>
            </g>

            {/* Moeda 3 ($) */}
            <g className="cf-loader-drop cf-loader-coin-3">
              <ellipse cx="0" cy="1.2" rx="6.2" ry="5.2" fill="#15803d" stroke="#064e3b" strokeWidth="1.4" />
              <ellipse cx="0" cy="0" rx="6.2" ry="5" fill={`url(#${coinGradId})`} stroke="#064e3b" strokeWidth="1.4" />
              <text
                x="0"
                y="2.3"
                textAnchor="middle"
                fontSize="6.5"
                fontWeight="800"
                fill="#064e3b"
                className="font-sans"
              >
                $
              </text>
            </g>
          </g>

          {/* Borda frontal da fenda por cima para sensação de profundidade */}
          <line
            x1="68"
            y1="91"
            x2="104"
            y2="108"
            stroke="#082e31"
            strokeWidth="2.4"
            strokeLinecap="round"
            className="cf-loader-safe"
          />

          {/* Brilhos rápidos ao entrar na fenda */}
          <g transform="translate(88, 96)">
            <g className="cf-loader-spark">
              <path d="M 0 -6 L 1.4 -1.4 L 6 0 L 1.4 1.4 L 0 6 L -1.4 1.4 L -6 0 L -1.4 -1.4 Z" fill="#6ee7b7" />
            </g>
          </g>
          <g transform="translate(100, 102)">
            <g className="cf-loader-spark cf-loader-spark-delay">
              <path d="M 0 -4.5 L 1.1 -1.1 L 4.5 0 L 1.1 1.1 L 0 4.5 L -1.1 1.1 L -4.5 0 L -1.1 -1.1 Z" fill="#bbf7d0" />
            </g>
          </g>
        </svg>
      </div>

      {message && (
        <div className="mt-2 flex flex-col items-center gap-1 text-center">
          <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal-800 dark:text-teal-300">
            <span>{message}</span>
            <span className="inline-flex items-center gap-0.5" aria-hidden="true">
              <span className="w-1 h-1 rounded-full bg-teal-600 dark:bg-teal-400 cf-loader-dot" />
              <span className="w-1 h-1 rounded-full bg-teal-600 dark:bg-teal-400 cf-loader-dot cf-loader-dot-2" />
              <span className="w-1 h-1 rounded-full bg-teal-600 dark:bg-teal-400 cf-loader-dot cf-loader-dot-3" />
            </span>
          </div>
          {subtitle && (
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs">
              {subtitle}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
