import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from './../../environments/environment';

export type Urgencia = 'critico' | 'urgente' | 'ok' | 'sin_ventas';
export type Prioridad = 'alta' | 'media' | 'baja';

export interface ItemReposicion {
  id: number;
  codigo: string;
  nombre: string;
  presentacion: string;
  marca: string | null;
  stock: number;
  abc: 'A' | 'B' | 'C';
  urgencia: Urgencia;
  demandaSemanal: number;
  coberturaSemanas: number | null;
  stockSeguridad: number;
  puntoReposicion: number;
  cantidadSugerida: number;
  /** Precio de lista neto (sin IVA) por unidad. */
  precio: number;
  mesesConDatos: number;
}

export interface LineaCompra {
  id: number;
  nombre: string;
  marca: string;
  urgencia: Urgencia;
  abc: 'A' | 'B' | 'C';
  cantidad: number;
  monto: number;
  entra: boolean;
}

export interface OrdenMarca {
  marca: string;
  articulos: number;
  unidades: number;
  monto: number;
  criticos: number;
  montoEnPresupuesto: number;
  articulosPostergados: number;
}

export interface PlanCompra {
  presupuesto: number | null;
  total: number;
  totalCriticos: number;
  enPresupuesto: number;
  postergado: number;
  criticosPostergados: number;
  marcas: OrdenMarca[];
  lineas: LineaCompra[];
}

export interface ResumenReposicion {
  generadoEn: string;
  parametros: { leadSemanas: number; cicloSemanas: number; nivelServicio: number };
  estacionalidadConfiable: boolean;
  estacionalidad: Record<string, number[]>;
  items: ItemReposicion[];
  compra: PlanCompra;
}

export interface PrioridadIa {
  id: number;
  nombre: string;
  prioridad: Prioridad;
  motivo: string;
  sugerencia: string;
}

export interface RecomendacionMarca {
  marca: string;
  prioridad: Prioridad;
  recomendacion: string;
}

export interface AnalisisReposicion {
  origen: 'ia' | 'estadistico';
  modelo?: string;
  generadoEn: string;
  presupuesto: number | null;
  resumen: string;
  marcas: RecomendacionMarca[];
  prioridades: PrioridadIa[];
}

@Injectable({ providedIn: 'root' })
export class ReabastecimientoService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/reabastecimiento`;

  /** `presupuesto` null = sin tope. */
  resumen(presupuesto: number | null = null) {
    const params = presupuesto === null ? new HttpParams() : new HttpParams().set('presupuesto', presupuesto);
    return this.http.get<ResumenReposicion>(this.url, { params });
  }

  analisis(presupuesto: number | null = null) {
    return this.http.post<AnalisisReposicion>(`${this.url}/analisis`, presupuesto === null ? {} : { presupuesto });
  }

  /** Informe PDF con el mismo cálculo y análisis que la pantalla. */
  reporte(presupuesto: number | null = null) {
    return this.http.post(`${this.url}/reporte`, presupuesto === null ? {} : { presupuesto }, { responseType: 'blob' });
  }
}
