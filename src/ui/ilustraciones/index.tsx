// Ilustraciones simples del camino. Cada una es un componente aparte para poder reemplazarla.
// Tamaño de referencia: 112 x 96.
const base = { viewBox: '0 0 112 96', width: 112, height: 96, 'aria-hidden': true } as const

const Sombra = () => <ellipse cx="56" cy="88" rx="40" ry="6" fill="var(--line)" />

export const Teclado = () => (
  <svg {...base}>
    <Sombra />
    <rect x="12" y="34" width="88" height="50" rx="8" fill="var(--ink)" />
    {[0, 1, 2, 3, 4, 5].map((i) => <rect key={i} x={17 + i * 13.3} y="40" width="12" height="38" rx="3" fill="#fff" />)}
    {[0, 1, 3, 4].map((i) => <rect key={i} x={25.5 + i * 13.3} y="40" width="8" height="22" rx="2" fill="var(--ink)" />)}
    <rect x="12" y="26" width="88" height="12" rx="6" fill="var(--brand)" />
  </svg>
)

export const Nota = () => (
  <svg {...base}>
    <Sombra />
    <ellipse cx="40" cy="70" rx="15" ry="11" fill="var(--do)" transform="rotate(-20 40 70)" />
    <rect x="51" y="18" width="6" height="52" rx="3" fill="var(--do)" />
    <path d="M57 18c14 4 22 12 22 26-6-8-12-10-22-10z" fill="var(--do)" />
    <circle cx="86" cy="26" r="5" fill="var(--mi)" />
    <circle cx="20" cy="30" r="4" fill="var(--sol)" />
  </svg>
)

export const Metronomo = () => (
  <svg {...base}>
    <Sombra />
    <path d="M40 84l10-70h12l10 70z" fill="var(--re)" />
    <path d="M44 84l8-56h8l8 56z" fill="#fff" opacity=".35" />
    <rect x="30" y="78" width="52" height="8" rx="4" fill="var(--ink)" />
    <rect x="54" y="22" width="4" height="54" rx="2" fill="var(--ink)" transform="rotate(18 56 74)" />
    <rect x="62" y="34" width="10" height="7" rx="2" fill="var(--ink)" />
  </svg>
)

export const Partitura = () => (
  <svg {...base}>
    <Sombra />
    <rect x="18" y="16" width="76" height="66" rx="6" fill="var(--surface)" stroke="var(--line)" stroke-width="3" />
    {[0, 1, 2, 3, 4].map((i) => <rect key={i} x="26" y={30 + i * 9} width="60" height="2" fill="var(--muted)" opacity=".5" />)}
    <circle cx="40" cy="57" r="5" fill="var(--la)" />
    <circle cx="56" cy="48" r="5" fill="var(--la)" />
    <circle cx="72" cy="39" r="5" fill="var(--la)" />
    <rect x="44" y="34" width="2.5" height="23" fill="var(--la)" />
    <rect x="60" y="25" width="2.5" height="23" fill="var(--la)" />
    <rect x="76" y="16" width="2.5" height="23" fill="var(--la)" />
  </svg>
)

export const Auriculares = () => (
  <svg {...base}>
    <Sombra />
    <path d="M24 64V50a32 32 0 0 1 64 0v14" fill="none" stroke="var(--ink)" stroke-width="8" stroke-linecap="round" />
    <rect x="14" y="54" width="22" height="30" rx="8" fill="var(--si)" />
    <rect x="76" y="54" width="22" height="30" rx="8" fill="var(--si)" />
    <rect x="18" y="58" width="6" height="22" rx="3" fill="#fff" opacity=".35" />
  </svg>
)

export const Trofeo = () => (
  <svg viewBox="0 0 40 40" width="34" height="34" aria-hidden="true">
    <path d="M12 6h16v8a8 8 0 0 1-16 0z" fill="currentColor" />
    <path d="M12 9H7a5 5 0 0 0 5 6M28 9h5a5 5 0 0 1-5 6" fill="none" stroke="currentColor" stroke-width="2.5" />
    <rect x="18" y="21" width="4" height="7" fill="currentColor" />
    <rect x="12" y="28" width="16" height="5" rx="2" fill="currentColor" />
  </svg>
)

/** Ilustraciones por fase, en el orden en que aparecen en el camino. */
export const POR_FASE: Record<number, (() => preact.JSX.Element)[]> = {
  1: [Teclado, Nota, Partitura],
  2: [Teclado, Metronomo, Nota],
  3: [Partitura, Nota, Metronomo],
  4: [Auriculares, Metronomo, Teclado],
}
