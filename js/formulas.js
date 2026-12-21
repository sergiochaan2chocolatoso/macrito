// ⚠ FÓRMULAS PROVISIONALES ⚠
// Se sustituirán por las que salgan de la investigación (ver FORMULAS.md en la carpeta del proyecto).

export const PROVISIONAL = true;

export const NIVELES_ACTIVIDAD = [
  { id: 'sedentario', nombre: 'Sedentario', desc: 'Trabajo sentado y casi sin ejercicio', factor: 1.2 },
  { id: 'ligero', nombre: 'Ligero', desc: 'Ejercicio 1–3 días por semana', factor: 1.375 },
  { id: 'moderado', nombre: 'Moderado', desc: 'Ejercicio 3–5 días por semana', factor: 1.55 },
  { id: 'alto', nombre: 'Alto', desc: 'Ejercicio intenso 6–7 días por semana', factor: 1.725 },
  { id: 'muy-alto', nombre: 'Muy alto', desc: 'Trabajo físico + entrenamiento diario', factor: 1.9 },
];

export const OBJETIVOS = [
  { id: 'perder', nombre: 'Perder grasa', ajuste: -0.15, proteinaKg: 2.0 },
  { id: 'mantener', nombre: 'Mantener', ajuste: 0, proteinaKg: 1.6 },
  { id: 'ganar', nombre: 'Ganar músculo', ajuste: 0.10, proteinaKg: 1.8 },
];

const PORCENTAJE_GRASA = 0.25; // 25 % de las calorías

// Mifflin-St Jeor (1990)
export function gastoReposo({ peso, altura, edad, sexo }) {
  const base = 10 * peso + 6.25 * altura - 5 * edad;
  return sexo === 'mujer' ? base - 161 : base + 5;
}

export function calcularObjetivos(perfil) {
  if (!perfil || !perfil.peso || !perfil.altura || !perfil.edad) return null;
  const nivel = NIVELES_ACTIVIDAD.find(n => n.id === perfil.actividad) || NIVELES_ACTIVIDAD[0];
  const objetivo = OBJETIVOS.find(o => o.id === perfil.objetivo) || OBJETIVOS[1];
  const reposo = gastoReposo(perfil);
  const total = reposo * nivel.factor;
  const kcal = total * (1 + objetivo.ajuste);
  const proteina = objetivo.proteinaKg * perfil.peso;
  const grasas = (kcal * PORCENTAJE_GRASA) / 9;
  const carbos = Math.max(0, (kcal - proteina * 4 - grasas * 9) / 4);
  const calculado = { kcal, proteina, grasas, carbos, reposo, total };

  // El cliente experto puede fijar sus propios valores a mano.
  const manual = perfil.manual || {};
  const final = { ...calculado };
  for (const k of ['kcal', 'proteina', 'grasas', 'carbos']) {
    if (manual[k] > 0) final[k] = manual[k];
  }
  final.calculado = calculado;
  return final;
}

// Agua diaria (PROVISIONAL, pendiente de investigación: tema 10 de FORMULAS.md)
export const ML_POR_KG = 35;
export const EXTRA_CREATINA_ML = 500;
export function aguaRecomendada(perfil) {
  if (!perfil || !perfil.peso) return 2000;
  const ml = ML_POR_KG * perfil.peso + (perfil.creatina ? EXTRA_CREATINA_ML : 0);
  return Math.round(ml / 50) * 50;
}

export function explicacionFormulas(perfil) {
  const nivel = NIVELES_ACTIVIDAD.find(n => n.id === perfil.actividad) || NIVELES_ACTIVIDAD[0];
  const objetivo = OBJETIVOS.find(o => o.id === perfil.objetivo) || OBJETIVOS[1];
  return [
    ['Gasto en reposo', 'Mifflin-St Jeor (1990): 10 × peso + 6,25 × altura − 5 × edad, +5 en hombres o −161 en mujeres.'],
    ['Gasto total', `Gasto en reposo × factor de actividad (${nivel.nombre}: ${nivel.factor}).`],
    ['Objetivo', `${objetivo.nombre}: ${objetivo.ajuste === 0 ? 'sin ajuste' : (objetivo.ajuste > 0 ? '+' : '') + Math.round(objetivo.ajuste * 100) + ' % de calorías'}.`],
    ['Proteína', `${objetivo.proteinaKg} g por kg de peso corporal.`],
    ['Grasas', `${PORCENTAJE_GRASA * 100} % de las calorías (1 g = 9 kcal).`],
    ['Carbohidratos', 'Las calorías restantes (1 g = 4 kcal).'],
    ['Agua', `${ML_POR_KG} ml por kg de peso corporal${perfil.creatina ? ` + ${EXTRA_CREATINA_ML} ml por tomar creatina` : ' (+' + EXTRA_CREATINA_ML + ' ml si tomas creatina)'}. Fuente: pendiente de investigación.`],
  ];
}
