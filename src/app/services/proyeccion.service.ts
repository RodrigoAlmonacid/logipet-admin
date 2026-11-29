import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from './../../environments/environment';

export interface Intervalo { central: number; bajo: number; alto: number }

export interface EventoService {
  numero: number;
  semana: string; // lunes "YYYY-MM-DD"
  semanaTemprana: string;
  semanaTardia: string | null;
}

export interface ResultadoCamion {
  id: number;
  interno: number;
  nombre: string;
  participacionPct: number;
  km: Intervalo;
  combustible: { litros: Intervalo; costo: Intervalo } | null;
  kmDesdeService: number;
  intervaloServiceKm: number;
  services: EventoService[];
  notas: string[];
}

export interface Backtest {
  modelo: 'promedio' | 'holt' | 'holt_estacional';
  errorPct: number;
  sesgoPct: number;
  semanas: number;
  puntos: { semana: string; real: number; pred: number }[];
}

export interface Proyeccion {
  generadoAt: string;
  escenario: { demanda: number; precioCombustible: number };
  horizonte: number;
  semanas: { historia: string[]; futuras: string[] };
  serieKm: { historia: number[]; central: number[]; bajo: number[]; alto: number[] };
  km: Intervalo;
  litros: Intervalo | null;
  costo: Intervalo | null;
  coberturaCombustiblePct: number;
  capacidad: {
    horasDisponibles: number;
    umbral: number;
    usoMedioPct: number;
    semanasSobreUmbral: { semana: string; usoPct: number; usoAltoPct: number }[];
  };
  camiones: ResultadoCamion[];
  serviciosEnHorizonte: number;
  modelo: { elegido: Backtest['modelo']; motivo: string; backtests: Backtest[] };
  advertencias: string[];
  parametros: { precioLitro: number; horasJornada: number; diasHabiles: number; umbralCapacidad: number };
}

export interface ResumenEscenario {
  km: Intervalo;
  litros: Intervalo | null;
  costoPesos: Intervalo | null;
  usoMedioFlotaPct: number;
  semanasSobreUmbral: number;
  servicios: number;
}
export interface AnalisisIa {
  origen: 'ia' | 'reglas';
  modelo: string | null;
  resumen: string;
  hallazgos: string[];
  recomendaciones: { accion: string; motivo: string; prioridad: 'alta' | 'media' | 'baja' }[];
  riesgos: string[];
  escenarios: { nombre: string; demanda: number; precioCombustible: number; justificacion: string; resultado: ResumenEscenario }[];
  nota?: string;
}

export interface CamionConfig {
  id: number;
  interno: number;
  marca: string;
  modelo: string | null;
  rendimientoKmL: number;
  intervaloServiceKm: number;
  ultimoServiceAt: string | null;
  kmPreviosService: number;
}
export interface ParametrosProyeccion { precio_litro: number; horas_jornada: number; dias_habiles: number; umbral_capacidad: number }

@Injectable({ providedIn: 'root' })
export class ProyeccionService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/proyecciones`;

  proyectar(p: { horizonte: number; demanda: number; precio: number }) {
    return this.http.get<Proyeccion>(this.url, { params: { horizonte: p.horizonte, demanda: p.demanda, precio: p.precio } });
  }
  analizar(p: { horizonte: number; demanda: number; precio: number; forzar?: boolean }) {
    return this.http.post<{ generadoAt: string; analisis: AnalisisIa }>(`${this.url}/analisis`, p);
  }
  /** Informe ejecutivo en PDF (historia, proyección, escenarios, recomendaciones y guía de presentación). */
  reporte(p: { horizonte: number; demanda: number; precio: number }) {
    return this.http.post(`${this.url}/reporte`, p, { responseType: 'blob' });
  }
  parametros() {
    return this.http.get<ParametrosProyeccion>(`${this.url}/parametros`);
  }
  guardarParametros(d: { precioLitro?: number; horasJornada?: number; diasHabiles?: number; umbralCapacidad?: number }) {
    return this.http.patch<ParametrosProyeccion>(`${this.url}/parametros`, d);
  }
  camiones() {
    return this.http.get<CamionConfig[]>(`${this.url}/camiones`);
  }
  actualizarCamion(id: number, d: { rendimientoKmL?: number; intervaloServiceKm?: number; ultimoServiceAt?: string | null; kmPreviosService?: number }) {
    return this.http.patch<CamionConfig>(`${this.url}/camiones/${id}`, d);
  }
}
