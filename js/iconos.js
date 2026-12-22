// Iconos sencillos (se sustituirán por los pictogramas de la plantilla de Craft).
const trazo = (contenido) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${contenido}</svg>`;

// Silueta plana del engranaje (8 dientes + agujero), centrada en 0,0. Se aplasta en perspectiva en ICONOS.ajustes.
const ENGRANAJE = 'M5.39 -0.28L6.99 0.37L6.54 2.51L4.81 2.45L4.01 3.61L4.68 5.2L2.85 6.39L1.67 5.14L0.28 5.39L-0.37 6.99L-2.51 6.54L-2.45 4.81L-3.61 4.01L-5.2 4.68L-6.39 2.85L-5.14 1.67L-5.39 0.28L-6.99 -0.37L-6.54 -2.51L-4.81 -2.45L-4.01 -3.61L-4.68 -5.2L-2.85 -6.39L-1.67 -5.14L-0.28 -5.39L0.37 -6.99L2.51 -6.54L2.45 -4.81L3.61 -4.01L5.2 -4.68L6.39 -2.85L5.14 -1.67ZM2 0a2 2 0 1 0-4 0a2 2 0 1 0 4 0Z';

// Cara sonriente (ojos de punto + sonrisa con la boca cerrada) para los perfiles con género.
const CARA = '<g fill="currentColor" stroke="none"><circle cx="10.5" cy="7.4" r=".7"/><circle cx="13.5" cy="7.4" r=".7"/></g><path d="M10.9 9.3q1.1 1.15 2.2 0" stroke-width="1.1"/>';

export const ICONOS = {
  inicio: trazo('<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>'),
  cocina: trazo('<path d="M4 10h16v7a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3z"/><path d="M2 10h20"/><path d="M9 6.5C9 5 10.3 4 12 4s3 1 3 2.5"/>'),
  // Recetas: espátula con mango de lápiz que acaba de escribir (trazo en cursiva hacia la izquierda).
  recetas: trazo('<path d="M8 17.9C8 19.4 7.2 20.3 6.6 19.6S5.8 17.4 5.3 17.3 4.6 18.6 4.7 19.6 4.3 21.2 3.8 20.6 3.2 18.2 2.6 18.1 2.1 19.8 2.3 21 2 22.9 1.2 22.2" stroke-width="1"/><g fill="currentColor" stroke="none"><circle cx="9.5" cy="19.3" r=".3"/><circle cx="10.3" cy="18.6" r=".25"/></g><g transform="translate(14.1 12.8) rotate(52) scale(.72) translate(-12 -12)" stroke-width="2.5"><rect x="8.8" y="1.2" width="6.4" height="7.2" rx="1.8"/><path d="M10.6 3.2v3.2M12 3.2v3.2M13.4 3.2v3.2" stroke-width=".7"/><path d="M12 8.4v1.6" stroke-width="2.2"/><rect x="10.3" y="10" width="3.4" height="1.9" rx=".4" stroke-width="1.95"/><path d="M10.6 10.95h2.8" stroke-width=".6"/><path d="M10.3 11.9h3.4v6H10.3z" stroke-width="1.95"/><path d="M11.4 12.6v4.6M12.6 12.6v4.6" stroke-width=".6"/><path d="M10.3 17.9L12 22.8l1.7-4.9" stroke-width="1.95"/><path d="M11.5 21.3L12 22.7l.5-1.4z" fill="currentColor" stroke-width=".6"/></g>'),
  registro: trazo('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
  mas: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>',
  // Perfil neutro (aún sin género). Cuando el perfil tiene sexo se usa perfilHombre / perfilMujer.
  perfil: trazo('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6 8-6s8 2 8 6"/>'),
  perfilHombre: trazo(`<circle cx="12" cy="8" r="4"/>${CARA}<path d="M4 21c0-4 3.6-6 8-6s8 2 8 6"/>`),
  // Mujer: melena rellena que cae a los hombros, flequillo y hombros algo más estrechos.
  perfilMujer: trazo(`<path d="M6 16.6C7.3 15.2 7 13 7.3 10.5 7.6 6 8.9 3.2 12 3.2s4.4 2.8 4.7 7.3c.3 2.5 0 4.7 1.3 6.1-1.5.2-2.6-.8-2.7-2.4-.1-1.4.3-3.2.65-5.6A4 4 0 1 0 8.05 8.6c.35 2.4.75 4.2.65 5.6-.1 1.6-1.2 2.6-2.7 2.4Z" fill="currentColor" fill-opacity="0.3" stroke-width="1.6"/><circle cx="12" cy="8" r="4"/><path d="M12.6 4.1c-.9 1.5-2.6 2.5-4.5 2.6" stroke-width="1.4"/>${CARA}<path d="M5.6 21c0-3.9 2.8-6 6.4-6s6.4 2.1 6.4 6"/>`),
  compra: trazo('<path d="M3 4h2l2.2 11.5h11L20 8H6"/><circle cx="9" cy="19.5" r="1.5"/><circle cx="17" cy="19.5" r="1.5"/>'),
  fuera: trazo('<path d="M7 3v18M4.5 3v5a2.5 2.5 0 0 0 5 0V3"/><path d="M18 21V3c-2.2 0-3.5 3-3.5 6.5S15.8 14 18 14"/>'),
  tutoriales: trazo('<circle cx="12" cy="12" r="9"/><path d="M10 8.5l5.5 3.5-5.5 3.5z"/>'),
  // Ajustes: hamburguesa flotando en cámara lenta. El engranaje (acostado en perspectiva,
  // opaco, con canto y agujero) hace de carne; panes, lechuga, tomate, pepinillo y queso
  // van al 32% de opacidad para que el engranaje destaque.
  ajustes: trazo(`<g opacity="0.32" stroke-width="1.3">
<g transform="rotate(-8 11.5 3.8)"><path d="M3.5 6.4C3.5 3 7 0.8 11.5 0.8S19.5 3 19.5 6.4Q11.5 7.6 3.5 6.4Z" fill="currentColor" fill-opacity="0.2"/><g fill="currentColor" stroke="none"><ellipse cx="7.6" cy="3.6" rx=".55" ry=".32" transform="rotate(-30 7.6 3.6)"/><ellipse cx="10.4" cy="2.4" rx=".55" ry=".32" transform="rotate(-10 10.4 2.4)"/><ellipse cx="13.6" cy="2.6" rx=".55" ry=".32" transform="rotate(15 13.6 2.6)"/><ellipse cx="11.8" cy="4.6" rx=".55" ry=".32"/><ellipse cx="15.8" cy="4.4" rx=".55" ry=".32" transform="rotate(30 15.8 4.4)"/><ellipse cx="8.9" cy="5.3" rx=".55" ry=".32"/></g></g>
<path transform="rotate(4 12 8.4)" d="M3.8 8.6q1.4-1.1 2.8 0t2.8 0 2.8 0 2.8 0 2.8 0 2.4-.2"/>
<ellipse cx="6" cy="10" rx="2.5" ry="0.95" transform="rotate(-12 6 10)" fill="currentColor" fill-opacity="0.2"/>
<ellipse cx="18.1" cy="9.6" rx="2.4" ry="0.9" transform="rotate(10 18.1 9.6)" fill="currentColor" fill-opacity="0.2"/>
<ellipse cx="12.3" cy="9.9" rx="1.3" ry="0.55" fill="currentColor" fill-opacity="0.2"/>
<path transform="rotate(-4 12 18.8)" d="M4 18.3Q12 17.4 20 18.3L19.3 19Q17.8 19.2 17.5 20.6Q17 19.3 15 19.4H8.4Q6.9 19.5 6.6 21Q6.2 19.3 4.7 19.1Z" fill="currentColor" fill-opacity="0.2"/>
<g transform="rotate(5 12 21.2)"><path d="M2.6 19.8Q12 18.6 21.4 19.8Q21.8 23.2 12 23.2T2.6 19.8Z" fill="currentColor" fill-opacity="0.2"/><g fill="currentColor" stroke="none"><ellipse cx="15.5" cy="21.6" rx=".45" ry=".28"/><ellipse cx="17" cy="21.4" rx=".45" ry=".28"/></g></g>
</g>
<g transform="translate(12 14.5) rotate(-6) scale(1 .45)"><path d="${ENGRANAJE}" fill="currentColor" fill-opacity="0.6" fill-rule="evenodd" stroke-width="1.2" vector-effect="non-scaling-stroke"/></g>
<g transform="translate(12 13.2) rotate(-6) scale(1 .45)"><path d="${ENGRANAJE}" fill="currentColor" fill-rule="evenodd" stroke-width="1.2" vector-effect="non-scaling-stroke"/></g>`),
  // Hoja: marca de "comida real".
  hoja: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M20.5 3.5C11 3 4.5 7 4.5 13.5c0 1.7.5 3.1 1.3 4.2C8 13 11.5 10 15.5 8.5 11.5 11.5 8.5 15 7 20.5l1.8.5c.3-1.1.6-2.1 1-3 6.7 1 11.2-4.5 10.7-14.5z"/></svg>',
  papelera: trazo('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-13M9 7V4h6v3"/>'),
  camara: trazo('<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/>'),
  copia:trazo('<path d="M12 15V4M7.5 8.5 12 4l4.5 4.5"/><path d="M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>'),
};
