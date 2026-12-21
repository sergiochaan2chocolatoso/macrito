// Contenido del creador (Sergio): lo ven todos los clientes, en solo lectura.
// Se publica con cada versión de la app; los datos de los clientes nunca llegan aquí.
//
// RECETAS: los ingredientes usan los id del catálogo base ('base-...', ver catalogo.js).
//   cant = gramos (o piezas si el alimento se mide por piezas, como el huevo o el plátano).
// TUTORIALES: titulo, texto y, opcionalmente, un enlace (por ejemplo, un vídeo de YouTube).

export const RECETAS_CREADOR = [
  {
    id: 'creador-ejemplo-1',
    nombre: 'Ejemplo: boniato con pollo y aguacate',
    grupo: 'salado',
    items: [
      { id: 'base-boniato', cant: 200 },
      { id: 'base-pollo', cant: 150 },
      { id: 'base-aguacate', cant: 70 },
      { id: 'base-aove', cant: 5 },
    ],
    instrucciones: '1º Pincha el boniato con un tenedor y hazlo al microondas 7-8 min.\n2º Haz el pollo a la plancha con una pizca de sal.\n3º Sirve con el aguacate en láminas y un chorrito de aceite.',
    notas: 'Receta de ejemplo para ver cómo queda: Sergio la cambiará por las suyas.',
  },
];

export const TUTORIALES = [
  // { id: 'tut-1', titulo: 'Cómo armar tu primer plato', texto: 'Explicación corta…', enlace: 'https://…' },
];
