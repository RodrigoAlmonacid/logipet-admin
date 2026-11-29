// Nombre legible de cada permiso para mostrar en pantalla ("cliente:create" -> "Clientes · Crear").
// Se arma con recurso + acción, así un permiso nuevo igual se muestra bien aunque no esté en las tablas.

const RECURSOS: Record<string, string> = {
  cliente: 'Clientes',
  comercio: 'Comercios',
  empleado: 'Empleados',
  articulo: 'Artículos',
  marca: 'Marcas',
  rol: 'Roles',
  pedido: 'Pedidos',
  stock: 'Stock',
  deposito: 'Depósitos',
  planruta: 'Hojas de ruta',
  camion: 'Camiones',
  envio: 'Envíos',
  proyeccion: 'Proyecciones',
};

const ACCIONES: Record<string, string> = {
  view: 'Ver',
  create: 'Crear',
  update: 'Editar',
  delete: 'Eliminar',
  manage: 'Administrar',
  confirm: 'Confirmar',
  cancel: 'Cancelar propios',
  cancel_any: 'Cancelar cualquiera',
  approve: 'Aprobar',
  reject: 'Rechazar',
  view_all: 'Ver todos',
  prepare: 'Preparar',
  route: 'Rutear',
  deliver: 'Entregar',
  optimize: 'Optimizar',
  dispatch: 'Despachar',
  view_own: 'Ver los propios',
  analyze: 'Analizar con IA',
  generate: 'Generar',
  config: 'Configurar',
};

export function etiquetaPermiso(codigo: string): string {
  const [recurso, accion] = codigo.split(':');
  const r = RECURSOS[recurso];
  const a = ACCIONES[accion];
  return r && a ? `${r} · ${a}` : codigo;
}
