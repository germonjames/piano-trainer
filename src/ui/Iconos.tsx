const s = { fill: 'none', stroke: 'currentColor', 'stroke-width': 2.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', viewBox: '0 0 24 24', 'aria-hidden': true } as const
export const Cerrar = () => <svg {...s}><path d="M6 6l12 12M18 6L6 18" /></svg>
export const Sonido = () => <svg {...s}><path d="M4 9v6h4l5 4V5L8 9H4z" /><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" /></svg>
export const Silencio = () => <svg {...s}><path d="M4 9v6h4l5 4V5L8 9H4z" /><path d="M17 9l5 5M22 9l-5 5" /></svg>
export const Ajustes = () => <svg {...s}><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1" /></svg>
export const Atras = () => <svg {...s}><path d="M15 5l-7 7 7 7" /></svg>
export const Candado = () => <svg {...s} width="22" height="22"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>
export const Check = () => <svg {...s} width="22" height="22"><path d="M5 12.5l4.5 4.5L19 7" /></svg>
export const Play = () => <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M7 4.5v15l12-7.5z" /></svg>
export const Llama = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
    <path fill="var(--re)" d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 1.5-5 3-6 0 2 1 3 2 3-1-3 0-6 1-9z" />
    <path fill="var(--mi)" d="M12 13c.5 2 3 3 3 5a3 3 0 0 1-6 0c0-1.5 1.5-3 3-5z" />
  </svg>
)
export const Repetir = () => <svg {...s} width="22" height="22"><path d="M4 12a8 8 0 0 1 14-5l2 2M20 12a8 8 0 0 1-14 5l-2-2" /><path d="M20 4v5h-5M4 20v-5h5" /></svg>
