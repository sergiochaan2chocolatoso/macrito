// Almacenamiento local en el propio dispositivo (IndexedDB).
// Nada sale del móvil: cada cliente tiene sus propios datos.

const NOMBRE_BD = 'dieta-app';
const VERSION_BD = 4;
export const ALMACENES = ['alimentos', 'comidas', 'ajustes', 'agua', 'planes', 'recetas'];

let bd = null;

function abrir() {
  if (bd) return Promise.resolve(bd);
  return new Promise((resolve, reject) => {
    const peticion = indexedDB.open(NOMBRE_BD, VERSION_BD);
    peticion.onupgradeneeded = () => {
      const b = peticion.result;
      for (const nombre of ALMACENES) {
        if (!b.objectStoreNames.contains(nombre)) b.createObjectStore(nombre, { keyPath: 'id' });
      }
    };
    peticion.onsuccess = () => { bd = peticion.result; resolve(bd); };
    peticion.onerror = () => reject(peticion.error);
  });
}

function operar(almacen, modo, accion) {
  return abrir().then(b => new Promise((resolve, reject) => {
    const tx = b.transaction(almacen, modo);
    const resultado = accion(tx.objectStore(almacen));
    tx.oncomplete = () => resolve(resultado && 'result' in resultado ? resultado.result : undefined);
    tx.onerror = () => reject(tx.error);
  }));
}

export const db = {
  todos: (almacen) => operar(almacen, 'readonly', s => s.getAll()),
  obtener: (almacen, id) => operar(almacen, 'readonly', s => s.get(id)),
  guardar: (almacen, objeto) => operar(almacen, 'readwrite', s => s.put(objeto)),
  borrar: (almacen, id) => operar(almacen, 'readwrite', s => s.delete(id)),
  guardarVarios: (almacen, lista) => operar(almacen, 'readwrite', s => { for (const o of lista) s.put(o); }),
  vaciar: (almacen) => operar(almacen, 'readwrite', s => s.clear()),
};

// Pide al navegador que no borre los datos (importante en iPhone).
export function pedirAlmacenamientoPersistente() {
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
}

export function nuevoId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}
