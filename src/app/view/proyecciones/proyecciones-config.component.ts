import { ChangeDetectionStrategy, Component, inject, model, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { forkJoin } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { TableModule } from 'primeng/table';
import { CamionConfig, ParametrosProyeccion, ProyeccionService } from '../../services/proyeccion.service';

// Parámetros de la proyección: precio del combustible, jornada y datos de cada camión
// (rendimiento, intervalo y fecha del último service). Sin estos datos el sistema no inventa costos.

interface FilaCamion {
  id: number;
  nombre: string;
  rendimientoKmL: number;
  intervaloServiceKm: number;
  ultimoServiceAt: Date | null;
  kmPreviosService: number;
}

@Component({
  selector: 'app-proyecciones-config',
  imports: [FormsModule, ButtonModule, DatePickerModule, DialogModule, InputNumberModule, MessageModule, TableModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p-dialog header="Parámetros de la proyección" [(visible)]="visible" [modal]="true" [style]="{ width: '60rem', maxWidth: '95vw' }"
      (onShow)="cargar()">
      @if (error()) { <p-message severity="error" styleClass="mb-3">{{ error() }}</p-message> }

      <h4 class="mt-0">Costos y jornada</h4>
      <div class="grid">
        <div class="col-12 md:col-6 lg:col-3 flex flex-column gap-1">
          <label class="text-sm font-medium" for="pc-precio">Precio del litro ($)</label>
          <p-inputnumber inputId="pc-precio" [(ngModel)]="parametros.precio_litro" mode="decimal" [minFractionDigits]="0" [maxFractionDigits]="2" [min]="1" styleClass="w-full" />
        </div>
        <div class="col-12 md:col-6 lg:col-3 flex flex-column gap-1">
          <label class="text-sm font-medium" for="pc-horas">Horas de jornada</label>
          <p-inputnumber inputId="pc-horas" [(ngModel)]="parametros.horas_jornada" [min]="1" [max]="24" styleClass="w-full" />
        </div>
        <div class="col-12 md:col-6 lg:col-3 flex flex-column gap-1">
          <label class="text-sm font-medium" for="pc-dias">Días de reparto por semana</label>
          <p-inputnumber inputId="pc-dias" [(ngModel)]="parametros.dias_habiles" [min]="1" [max]="7" styleClass="w-full" />
        </div>
        <div class="col-12 md:col-6 lg:col-3 flex flex-column gap-1">
          <label class="text-sm font-medium" for="pc-umbral">Alerta de capacidad (%)</label>
          <p-inputnumber inputId="pc-umbral" [(ngModel)]="umbralPct" [min]="30" [max]="100" styleClass="w-full" />
        </div>
      </div>

      <h4>Camiones</h4>
      <p class="text-color-secondary text-sm mt-0">
        Con el rendimiento se calcula el combustible. Con el intervalo y la fecha del último service se calcula cuándo toca el próximo.
        Si no hay fecha de service, se usan los km cargados a mano como "km desde el último service".
      </p>
      <p-table [value]="filas()" styleClass="p-datatable-sm" [scrollable]="true">
        <ng-template #header>
          <tr>
            <th>Camión</th>
            <th>Rendimiento (km/l)</th>
            <th>Service cada (km)</th>
            <th>Último service</th>
            <th>Km previos *</th>
          </tr>
        </ng-template>
        <ng-template #body let-f>
          <tr>
            <td>{{ f.nombre }}</td>
            <td><p-inputnumber [(ngModel)]="f.rendimientoKmL" [minFractionDigits]="0" [maxFractionDigits]="1" [min]="0" [max]="100" inputStyleClass="w-8rem" /></td>
            <td><p-inputnumber [(ngModel)]="f.intervaloServiceKm" [min]="0" [max]="200000" inputStyleClass="w-8rem" /></td>
            <td><p-datepicker [(ngModel)]="f.ultimoServiceAt" dateFormat="dd/mm/yy" [showClear]="true" [maxDate]="hoy" appendTo="body" inputStyleClass="w-8rem" /></td>
            <td><p-inputnumber [(ngModel)]="f.kmPreviosService" [min]="0" [max]="200000" inputStyleClass="w-8rem" /></td>
          </tr>
        </ng-template>
      </p-table>
      <small class="text-color-secondary">* Solo se usa si no hay fecha de último service.</small>

      <ng-template #footer>
        <p-button label="Cancelar" [text]="true" (onClick)="visible.set(false)" />
        <p-button label="Guardar" icon="pi pi-check" [loading]="guardando()" (onClick)="guardar()" />
      </ng-template>
    </p-dialog>
  `,
})
export class ProyeccionesConfigComponent {
  private readonly service = inject(ProyeccionService);

  readonly visible = model(false);
  readonly guardado = output<void>();

  protected readonly hoy = new Date();
  protected parametros: ParametrosProyeccion = { precio_litro: 0, horas_jornada: 8, dias_habiles: 5, umbral_capacidad: 0.85 };
  protected umbralPct = 85;
  protected readonly filas = signal<FilaCamion[]>([]);
  protected readonly error = signal('');
  protected readonly guardando = signal(false);

  protected cargar(): void {
    this.error.set('');
    forkJoin({ p: this.service.parametros(), c: this.service.camiones() }).subscribe({
      next: ({ p, c }) => {
        this.parametros = { ...p };
        this.umbralPct = Math.round(p.umbral_capacidad * 100);
        this.filas.set(c.map((x) => this.aFila(x)));
      },
      error: () => this.error.set('No se pudieron cargar los parámetros.'),
    });
  }

  private aFila(c: CamionConfig): FilaCamion {
    return {
      id: c.id,
      nombre: `Interno ${c.interno} · ${c.marca}${c.modelo ? ' ' + c.modelo : ''}`,
      rendimientoKmL: c.rendimientoKmL,
      intervaloServiceKm: c.intervaloServiceKm,
      ultimoServiceAt: c.ultimoServiceAt ? new Date(c.ultimoServiceAt) : null,
      kmPreviosService: c.kmPreviosService,
    };
  }

  protected guardar(): void {
    this.guardando.set(true);
    this.error.set('');
    const p = this.parametros;
    const llamadas = [
      this.service.guardarParametros({
        precioLitro: Number(p.precio_litro),
        horasJornada: Number(p.horas_jornada),
        diasHabiles: Number(p.dias_habiles),
        umbralCapacidad: Number(this.umbralPct) / 100,
      }),
      ...this.filas().map((f) =>
        this.service.actualizarCamion(f.id, {
          rendimientoKmL: Number(f.rendimientoKmL ?? 0),
          intervaloServiceKm: Math.round(Number(f.intervaloServiceKm ?? 0)),
          ultimoServiceAt: f.ultimoServiceAt ? f.ultimoServiceAt.toISOString() : null,
          kmPreviosService: Number(f.kmPreviosService ?? 0),
        }),
      ),
    ];
    forkJoin(llamadas).subscribe({
      next: () => {
        this.guardando.set(false);
        this.visible.set(false);
        this.guardado.emit();
      },
      error: (e) => {
        this.guardando.set(false);
        const m = e?.error?.message;
        this.error.set(Array.isArray(m) ? m.join(' · ') : (m ?? 'No se pudo guardar. Revisá los valores.'));
      },
    });
  }
}
