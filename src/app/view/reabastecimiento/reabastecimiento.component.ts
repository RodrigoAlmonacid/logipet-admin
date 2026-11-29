import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { InputNumberModule } from 'primeng/inputnumber';
import { ProgressBarModule } from 'primeng/progressbar';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { TooltipModule } from 'primeng/tooltip';
import { AuthService } from '../../services/auth.service';
import { PERMISOS } from '../../helpers/permisos.constants';
import { descargarArchivo, nombreConFecha } from '../../helpers/descargar';
import {
  AnalisisReposicion, ItemReposicion, OrdenMarca, Prioridad, ReabastecimientoService, RecomendacionMarca,
  ResumenReposicion, Urgencia,
} from '../../services/reabastecimiento.service';

type Filtro = 'todos' | 'accion' | 'altaDemanda';

@Component({
  selector: 'app-reabastecimiento',
  imports: [
    CurrencyPipe, DecimalPipe, FormsModule, ButtonModule, CardModule, InputNumberModule, ProgressBarModule,
    TableModule, TagModule, ToastModule, TooltipModule,
  ],
  providers: [MessageService],
  templateUrl: './reabastecimiento.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReabastecimientoComponent implements OnInit {
  private readonly service = inject(ReabastecimientoService);
  private readonly messages = inject(MessageService);
  private readonly auth = inject(AuthService);

  protected readonly puedeAnalizar = computed(() => this.auth.can(PERMISOS.STOCK_ANALYZE));
  protected readonly analisis = signal<AnalisisReposicion | null>(null);
  protected readonly analizando = signal(false);
  protected readonly descargando = signal(false);

  protected readonly resumen = signal<ResumenReposicion | null>(null);
  protected readonly loading = signal(false);
  protected readonly filtro = signal<Filtro>('accion');
  /** Marca elegida en las tarjetas de compra: filtra la tabla. */
  protected readonly marcaFiltro = signal<string | null>(null);

  /** Lo que escribe el usuario en el campo y el presupuesto con el que se calculó lo que se ve. */
  protected presupuestoInput: number | null = null;
  protected readonly presupuesto = signal<number | null>(null);

  protected readonly opcionesFiltro: { label: string; value: Filtro }[] = [
    { label: 'Requieren acción', value: 'accion' },
    { label: 'Alta demanda (A)', value: 'altaDemanda' },
    { label: 'Todos', value: 'todos' },
  ];

  protected readonly compra = computed(() => this.resumen()?.compra ?? null);

  protected readonly items = computed<ItemReposicion[]>(() => {
    const marca = this.marcaFiltro();
    const todos = (this.resumen()?.items ?? []).filter((i) => !marca || (i.marca ?? 'Sin marca') === marca);
    switch (this.filtro()) {
      case 'accion': return todos.filter((i) => i.urgencia === 'critico' || i.urgencia === 'urgente');
      case 'altaDemanda': return todos.filter((i) => i.abc === 'A');
      default: return todos;
    }
  });

  protected readonly conteo = computed(() => {
    const items = this.resumen()?.items ?? [];
    return {
      criticos: items.filter((i) => i.urgencia === 'critico').length,
      urgentes: items.filter((i) => i.urgencia === 'urgente').length,
    };
  });

  /** % de la compra sugerida que entra en el presupuesto (100 si no hay tope). */
  protected readonly coberturaPresupuesto = computed(() => {
    const c = this.compra();
    if (!c || !c.total) return 100;
    return Math.round((c.enPresupuesto / c.total) * 100);
  });

  /** El análisis mostrado se hizo con otro presupuesto: hay que volver a analizar. */
  protected readonly analisisDesactualizado = computed(() => {
    const a = this.analisis();
    return !!a && a.presupuesto !== this.presupuesto();
  });

  private readonly recomendaciones = computed(
    () => new Map((this.analisis()?.marcas ?? []).map((m) => [m.marca, m])),
  );

  protected recomendacionDe(marca: string): RecomendacionMarca | undefined {
    return this.analisisDesactualizado() ? undefined : this.recomendaciones().get(marca);
  }

  protected porcentaje(m: OrdenMarca): number {
    return m.monto ? Math.round((m.montoEnPresupuesto / m.monto) * 100) : 100;
  }

  protected toggleMarca(marca: string): void {
    this.marcaFiltro.update((actual) => (actual === marca ? null : marca));
  }

  protected severidad(u: Urgencia): 'danger' | 'warn' | 'success' | 'secondary' {
    return ({ critico: 'danger', urgente: 'warn', ok: 'success', sin_ventas: 'secondary' } as const)[u];
  }
  protected etiqueta(u: Urgencia): string {
    return { critico: 'Crítico', urgente: 'Urgente', ok: 'Ok', sin_ventas: 'Sin ventas' }[u];
  }
  protected severidadPrioridad(p: Prioridad): 'danger' | 'warn' | 'secondary' {
    return ({ alta: 'danger', media: 'warn', baja: 'secondary' } as const)[p];
  }
  protected etiquetaPrioridad(p: Prioridad): string {
    return { alta: 'Prioridad alta', media: 'Prioridad media', baja: 'Prioridad baja' }[p];
  }

  ngOnInit(): void {
    this.cargar();
  }

  protected aplicarPresupuesto(): void {
    const valor = this.presupuestoInput && this.presupuestoInput > 0 ? this.presupuestoInput : null;
    if (valor === this.presupuesto()) return;
    this.presupuesto.set(valor);
    this.cargar();
  }

  protected quitarPresupuesto(): void {
    this.presupuestoInput = null;
    this.aplicarPresupuesto();
  }

  private cargar(): void {
    this.loading.set(true);
    this.service.resumen(this.presupuesto()).subscribe({
      next: (r) => { this.resumen.set(r); this.loading.set(false); },
      error: (err: HttpErrorResponse) => { this.loading.set(false); this.mostrarError(err); },
    });
  }

  analizar(): void {
    this.analizando.set(true);
    this.service.analisis(this.presupuesto()).subscribe({
      next: (a) => { this.analisis.set(a); this.analizando.set(false); },
      error: (err: HttpErrorResponse) => { this.analizando.set(false); this.mostrarError(err); },
    });
  }

  /** El informe usa el mismo presupuesto y el mismo análisis (queda en caché en el back). */
  descargarInforme(): void {
    this.descargando.set(true);
    this.service.reporte(this.presupuesto()).subscribe({
      next: (blob) => { descargarArchivo(blob, nombreConFecha('reabastecimiento')); this.descargando.set(false); },
      // la respuesta de error llega como Blob (se pidió un PDF): se muestra un mensaje genérico
      error: () => {
        this.descargando.set(false);
        this.messages.add({ severity: 'error', summary: 'Error', detail: 'No se pudo generar el informe.' });
      },
    });
  }

  private mostrarError(err: HttpErrorResponse): void {
    const m = err.error?.message;
    this.messages.add({ severity: 'error', summary: 'Error', detail: Array.isArray(m) ? m.join(' · ') : (m ?? 'Ocurrió un error inesperado.') });
  }
}
