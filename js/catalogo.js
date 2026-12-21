// Catálogo base de alimentos (aparecen como "Sugerencias" hasta que el cliente los añade a su cocina).
// Valores APROXIMADOS por 100 g, tomados de USDA FoodData Central (dominio público).
// Cada cliente puede editarlos. Se revisarán con la investigación (FORMULAS.md).
//
// Formato de cada fila:
// [id, nombre, grupo, columnas, comidaReal, gramosPorPieza (0 = se mide en gramos), raciónHabitual (g o piezas),
//  kcal, carbos, proteína, grasas, fibra, azúcares, calcio mg, hierro mg, magnesio mg, zinc mg, potasio mg, vitamina C mg]
// grupo: 'salado' | 'dulce' | 'ambos'.  columnas: c = carbos, p = proteína, g = grasas

const FILAS = [
  // --- Salado: carbohidratos ---
  ['arroz-blanco', 'Arroz blanco cocido', 'salado', 'c', 1, 0, 200, 130, 28.2, 2.7, 0.3, 0.4, 0.1, 10, 0.2, 12, 0.5, 35, 0],
  ['arroz-integral', 'Arroz integral cocido', 'salado', 'c', 1, 0, 200, 123, 25.6, 2.7, 1.0, 1.6, 0.2, 3, 0.6, 39, 0.7, 86, 0],
  ['pasta-integral', 'Pasta integral cocida', 'salado', 'c', 1, 0, 200, 149, 30, 6, 1.7, 3.9, 0.8, 13, 1.3, 36, 1.1, 96, 0],
  ['patata', 'Patata cocida', 'salado', 'c', 1, 0, 200, 87, 20.1, 1.9, 0.1, 1.8, 0.9, 5, 0.3, 22, 0.3, 379, 13],
  ['boniato', 'Boniato asado', 'salado', 'c', 1, 0, 200, 90, 20.7, 2.0, 0.2, 3.3, 6.5, 38, 0.7, 27, 0.3, 475, 19.6],
  ['quinoa', 'Quinoa cocida', 'salado', 'c', 1, 0, 150, 120, 21.3, 4.4, 1.9, 2.8, 0.9, 17, 1.5, 64, 1.1, 172, 0],
  ['pan-integral', 'Pan 100% integral', 'salado', 'c', 1, 0, 60, 252, 43, 12.5, 3.5, 6, 4.4, 125, 2.5, 76, 1.8, 250, 0],
  ['lentejas', 'Lentejas cocidas', 'salado', 'cp', 1, 0, 200, 116, 20.1, 9.0, 0.4, 7.9, 1.8, 19, 3.3, 36, 1.3, 369, 1.5],
  ['garbanzos', 'Garbanzos cocidos', 'salado', 'cp', 1, 0, 200, 164, 27.4, 8.9, 2.6, 7.6, 4.8, 49, 2.9, 48, 1.5, 291, 1.3],
  ['remolacha', 'Remolacha cocida', 'salado', 'c', 1, 0, 100, 44, 10, 1.7, 0.2, 2, 8, 16, 0.8, 23, 0.35, 305, 3.6],
  ['brocoli', 'Brócoli cocido', 'salado', 'c', 1, 0, 150, 35, 7.2, 2.4, 0.4, 3.3, 1.4, 40, 0.7, 21, 0.45, 293, 64.9],
  ['espinacas', 'Espinacas crudas', 'salado', 'c', 1, 0, 100, 23, 3.6, 2.9, 0.4, 2.2, 0.4, 99, 2.7, 79, 0.5, 558, 28],
  ['tomate', 'Tomate', 'salado', 'c', 1, 0, 150, 18, 3.9, 0.9, 0.2, 1.2, 2.6, 10, 0.3, 11, 0.2, 237, 13.7],

  // --- Salado: proteína ---
  ['pollo', 'Pechuga de pollo cocinada', 'salado', 'p', 1, 0, 150, 165, 0, 31, 3.6, 0, 0, 15, 1.0, 29, 1.0, 256, 0],
  ['ternera', 'Ternera magra cocinada', 'salado', 'p', 1, 0, 150, 171, 0, 26, 6.6, 0, 0, 7, 2.9, 22, 6.3, 370, 0],
  ['atun', 'Atún al natural (lata)', 'salado', 'p', 1, 0, 80, 116, 0, 25.5, 0.8, 0, 0, 11, 1.5, 27, 0.7, 237, 0],
  ['sardinas', 'Sardinas en aceite (escurridas)', 'salado', 'pg', 1, 0, 80, 208, 0, 24.6, 11.5, 0, 0, 382, 2.9, 39, 1.3, 397, 0],
  ['salmon', 'Salmón cocinado', 'salado', 'pg', 1, 0, 150, 206, 0, 22, 12.4, 0, 0, 15, 0.3, 30, 0.4, 384, 0],
  ['merluza', 'Merluza cocinada', 'salado', 'p', 1, 0, 150, 86, 0, 18.3, 1.3, 0, 0, 33, 0.3, 32, 0.4, 363, 0],
  ['tofu', 'Tofu firme', 'salado', 'p', 1, 0, 125, 144, 2.8, 17.3, 8.7, 2.3, 0.6, 683, 2.7, 58, 1.6, 237, 0],
  ['queso-curado', 'Queso curado', 'salado', 'pg', 1, 0, 30, 403, 1.3, 24.9, 33.1, 0, 0.5, 721, 0.7, 28, 3.1, 98, 0],
  ['huevo', 'Huevo', 'ambos', 'pg', 1, 50, 2, 143, 0.7, 12.6, 9.5, 0, 0.4, 56, 1.75, 12, 1.3, 138, 0],
  ['queso-fresco', 'Queso fresco batido / cottage', 'ambos', 'p', 1, 0, 100, 98, 3.4, 11.1, 4.3, 0, 2.7, 83, 0.1, 8, 0.4, 104, 0],
  ['yogur-griego', 'Yogur griego natural', 'ambos', 'p', 1, 0, 125, 97, 4, 9, 5, 0, 4, 100, 0, 11, 0.5, 141, 0],
  ['yogur', 'Yogur natural', 'ambos', 'p', 1, 0, 125, 61, 4.7, 3.5, 3.3, 0, 4.7, 121, 0.05, 12, 0.6, 155, 0.5],

  // --- Grasas ---
  ['aove', 'Aceite de oliva virgen extra', 'salado', 'g', 1, 0, 10, 884, 0, 0, 100, 0, 0, 1, 0.6, 0, 0, 1, 0],
  ['aceitunas', 'Aceitunas', 'salado', 'g', 1, 0, 30, 115, 6.3, 0.8, 10.7, 3.2, 0, 88, 3.3, 4, 0.2, 8, 0],
  ['aguacate', 'Aguacate', 'ambos', 'g', 1, 0, 70, 160, 8.5, 2.0, 14.7, 6.7, 0.7, 12, 0.55, 29, 0.6, 485, 10],
  ['nueces', 'Nueces', 'ambos', 'g', 1, 0, 30, 654, 13.7, 15.2, 65.2, 6.7, 2.6, 98, 2.9, 158, 3.1, 441, 1.3],
  ['almendras', 'Almendras', 'ambos', 'g', 1, 0, 30, 579, 21.6, 21.2, 49.9, 12.5, 4.4, 269, 3.7, 270, 3.1, 733, 0],
  ['anacardos', 'Anacardos', 'ambos', 'g', 1, 0, 30, 553, 30.2, 18.2, 43.9, 3.3, 5.9, 37, 6.7, 292, 5.8, 660, 0.5],
  ['semillas-calabaza', 'Semillas de calabaza', 'ambos', 'gp', 1, 0, 20, 559, 10.7, 30.2, 49, 6, 1.4, 46, 8.8, 592, 7.8, 809, 1.9],
  ['crema-cacahuete', 'Crema de cacahuete 100%', 'ambos', 'gp', 1, 0, 20, 588, 20, 25, 50, 6, 5, 43, 1.9, 154, 2.5, 649, 0],

  // --- Dulce ---
  ['avena', 'Copos de avena', 'ambos', 'c', 1, 0, 50, 379, 67.7, 13.2, 6.5, 10.1, 1, 52, 4.3, 138, 3.6, 362, 0],
  ['platano', 'Plátano', 'dulce', 'c', 1, 120, 1, 89, 22.8, 1.1, 0.3, 2.6, 12.2, 5, 0.26, 27, 0.15, 358, 8.7],
  ['manzana', 'Manzana', 'dulce', 'c', 1, 180, 1, 52, 13.8, 0.3, 0.2, 2.4, 10.4, 6, 0.1, 5, 0.04, 107, 4.6],
  ['kiwi', 'Kiwi', 'dulce', 'c', 1, 75, 2, 61, 14.7, 1.1, 0.5, 3, 9, 34, 0.3, 17, 0.14, 312, 92.7],
  ['naranja', 'Naranja', 'dulce', 'c', 1, 150, 1, 47, 11.8, 0.9, 0.1, 2.4, 9.4, 40, 0.1, 10, 0.07, 181, 53.2],
  ['fresas', 'Fresas', 'dulce', 'c', 1, 0, 150, 32, 7.7, 0.7, 0.3, 2, 4.9, 16, 0.4, 13, 0.14, 153, 58.8],
  ['arandanos', 'Arándanos', 'dulce', 'c', 1, 0, 100, 57, 14.5, 0.7, 0.3, 2.4, 10, 6, 0.3, 6, 0.16, 77, 9.7],
  ['datiles', 'Dátiles', 'ambos', 'c', 1, 24, 2, 277, 75, 1.8, 0.15, 6.7, 66.5, 64, 0.9, 54, 0.44, 696, 0],
  ['zumo-naranja', 'Zumo de naranja natural', 'ambos', 'c', 0, 0, 200, 45, 10.4, 0.7, 0.2, 0.2, 8.4, 11, 0.2, 11, 0.05, 200, 50],
  ['miel', 'Miel', 'dulce', 'c', 1, 0, 15, 304, 82.4, 0.3, 0, 0.2, 82, 6, 0.4, 2, 0.2, 52, 0.5],
  ['chocolate-85', 'Chocolate negro 85%', 'dulce', 'g', 1, 0, 20, 598, 45.9, 7.8, 42.6, 10.9, 24, 73, 11.9, 228, 3.3, 715, 0],
];

const LETRA_A_COLUMNA = { c: 'carbos', p: 'proteina', g: 'grasas' };

export const NUTRIENTES = [
  // clave, nombre, unidad
  ['kcal', 'Calorías', 'kcal'],
  ['carbos', 'Carbohidratos', 'g'],
  ['proteina', 'Proteína', 'g'],
  ['grasas', 'Grasas', 'g'],
  ['fibra', 'Fibra', 'g'],
  ['azucares', 'Azúcares', 'g'],
  ['calcio', 'Calcio', 'mg'],
  ['hierro', 'Hierro', 'mg'],
  ['magnesio', 'Magnesio', 'mg'],
  ['zinc', 'Zinc', 'mg'],
  ['potasio', 'Potasio', 'mg'],
  ['vitC', 'Vitamina C', 'mg'],
];

export function catalogoBase() {
  return FILAS.map(f => {
    const [id, nombre, grupo, cols, real, porPieza, racion, ...valores] = f;
    const v = {};
    NUTRIENTES.forEach(([clave], i) => { v[clave] = valores[i]; });
    return {
      id: 'base-' + id,
      nombre,
      grupo,
      columnas: [...cols].map(l => LETRA_A_COLUMNA[l]),
      real: !!real,
      gramosPieza: porPieza,      // 0 = se mide en gramos
      racion,                      // gramos, o nº de piezas si gramosPieza > 0
      valores: v,                  // por 100 g
      supermercados: [],
      enCocina: false,             // false = aparece en "Sugerencias"
      deCatalogo: true,
      ultimasCantidades: [],
    };
  });
}
