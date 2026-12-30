const PIEL = ['#e2ae86', '#b97a52', '#8a5636'];
const PELO = ['#4a2c1a', '#2b1b14', '#6b4222'];

/** Una persona con toga, estola y birrete. */
function Persona({ x, y, escala, tono, melena = true, diploma = false }: { x: number; y: number; escala: number; tono: number; melena?: boolean; diploma?: boolean }) {
  const piel = PIEL[tono];
  const pelo = PELO[tono];
  return <g transform={`translate(${x} ${y}) scale(${escala})`}>
    {melena && <path d="M-31 -6c-6 34 -8 52 -2 66h66c6-14 4-32-2-66z" fill={pelo} />}
    <path d="M-88 190c0-78 22-112 60-122h56c38 10 60 44 60 122z" fill="#20344f" />
    <path d="M-13 44h26v26c0 10-26 10-26 0z" fill={piel} />
    <path d="M-26 66l26 34 26-34 10 5-24 120h-24l-24-120z" fill="#d8a94c" />
    <path d="M-14 64L0 92l14-28z" fill="#fff" />
    <ellipse cx="0" cy="10" rx="31" ry="38" fill={piel} />
    <path d="M-32 6c-2-34 14-42 32-42s34 8 32 42c-6-16-14-22-32-22s-26 6-32 22z" fill={pelo} />
    <circle cx="-11" cy="10" r="3" fill="#26170f" /><circle cx="11" cy="10" r="3" fill="#26170f" />
    <path d="M-12 25c6 9 18 9 24 0z" fill="#fff" stroke="#8d4334" strokeWidth="1.5" />
    <path d="M-31 -14c0-16 62-16 62 0v-14h-62z" fill="#142338" /><path d="M0 -58L58 -36 0 -14 -58 -36z" fill="#1b2f4a" />
    <path d="M0 -36L44 -30V-4" stroke="#d8a94c" strokeWidth="3" fill="none" /><path d="M40 -5h8l2 15H38z" fill="#d8a94c" />
    {diploma && <><g transform="translate(44 118) rotate(-24)"><rect x="-34" y="-10" width="68" height="20" rx="9" fill="#fbf3df" /><rect x="-5" y="-11" width="10" height="22" fill="#a83a32" /></g><circle cx="38" cy="132" r="12" fill={piel} /></>}
  </g>;
}

/** El auditorio de la tarjeta principal. Es decorativo: lo que dice está en el texto de al lado. */
export function Escenario() {
  return <svg viewBox="0 0 600 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="absolute inset-0 size-full">
    <rect width="600" height="400" fill="#1a2c45" />
    <path d="M300 0L90 400h420z" fill="#f3d79b" opacity=".18" />
    <path d="M0 0h90c0 120-20 200-90 260zM600 0h-90c0 120 20 200 90 260z" fill="#7b2430" />
    <path d="M30 0c0 90-6 160-30 210M60 0c0 100-14 180-60 230M570 0c0 90 6 160 30 210M540 0c0 100 14 180 60 230" stroke="#0003" strokeWidth="8" fill="none" />
    <path d="M0 270h600v130H0z" fill="#8a5a33" /><path d="M0 270h600v12H0z" fill="#b48338" />
    <rect x="180" y="60" width="240" height="60" rx="6" fill="#fbf6ea" />
    <text x="300" y="98" textAnchor="middle" fontWeight="700" fontSize="22" fill="#16181d">Ceremonia de grado</text>
    <Persona x={200} y={215} escala={0.5} tono={1} /><Persona x={300} y={205} escala={0.58} tono={0} diploma /><Persona x={400} y={215} escala={0.5} tono={2} melena={false} />
    {[30, 95, 160, 225, 290, 355, 420, 485, 550].map((x, indice) => <g key={x} transform={`translate(${x} ${370 + (indice % 2) * 8})`} fill="#101d2e">
      <circle r="19" /><path d="M-34 46c0-30 68-30 68 0z" /><path d="M0-30l28 10-28 10-28-10z" fill="#16273d" />
    </g>)}
  </svg>;
}
