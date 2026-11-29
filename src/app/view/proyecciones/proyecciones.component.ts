import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { ChartModule } from 'primeng/chart';
import { MessageModule } from 'primeng/message';
import { PanelModule } from 'primeng/panel';
import { ProgressBarModule } from 'primeng/progressbar';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { AuthService } from '../../services/auth.service';
import { AnalisisIa, Backtest, EventoService, Intervalo, Proyeccion, ProyeccionService } from '../../services/proyeccion.service';
import { ProyeccionesConfigComponent } from './proyecciones-config.component';
import { NgTemplateOutlet } from '@angular/common';
import { TooltipModule } from 'primeng/tooltip';
import { descargarArchivo, nombreConFecha } from '../../helpers/descargar';

// Proyecciones de la flota (rol gerencia).
// Todos los números los calcula el backend con un modelo estadístico validado contra lo que realmente pasó
// (backtesting). Los escenarios también los calcula el backend; la IA los interpreta y redacta el análisis.

const HORIZONTES = [
  { label: 'Próximo trimestre (13 semanas)', value: 13 },
  { label: 'Próximo semestre (26 semanas)', value: 26 },
  { label: 'Próximo año (52 semanas)', value: 52 },
];
const VARIACIONES = [
  { label: '−20 %', value: 0.8 },
  { label: '−10 %', value: 0.9 },
  { label: 'Sin cambio', value: 1 },
  { label: '+10 %', value: 1.1 },
  { label: '+20 %', value: 1.2 },
  { label: '+30 %', value: 1.3 },
  { label: '+50 %', value: 1.5 },
];
const NOMBRE_MODELO: Record<Backtest['modelo'], string> = {
  promedio: 'Promedio reciente',
  holt: 'Tendencia',
  holt_estacional: 'Tendencia + estacionalidad mensual',
};
const SEMANAS_DE_HISTORIA_EN_GRAFICO = 26;
const AZUL = '#2a78d6'; // dato real
const NARANJA = '#eb6834'; // proyección

@Component({
  selector: 'app-proyecciones',
  imports: [FormsModule, ButtonModule, CardModule, ChartModule, MessageModule, PanelModule, ProgressBarModule, SelectModule, TableModule, TagModule, TooltipModule, NgTemplateOutlet, ProyeccionesConfigComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
      <div>
        <h2 class="m-0"><i class="pi pi-chart-line mr-2"></i>Proyecciones de la flota</h2>
        <small class="text-color-secondary">Kilómetros, combustible, services y capacidad. Basado en los envíos optimizados y despachados.</small>
      </div>
      @if (puedeConfigurar) {
        <p-button label="Parámetros" icon="pi pi-cog" severity="secondary" [outlined]="true" (onClick)="configAbierta.set(true)" />
      }
    </div>

    <div class="flex flex-wrap gap-3 mb-3 align-items-end">
      <div class="flex flex-column gap-1">
        <label class="text-sm font-medium" for="py-hor">Horizonte</label>
        <p-select inputId="py-hor" [options]="horizontes" optionLabel="label" optionValue="value" [ngModel]="horizonte()" (ngModelChange)="cambiar({ horizonte: $event })" appendTo="body" />
      </div>
      <div class="flex flex-column gap-1">
        <label class="text-sm font-medium" for="py-dem">Escenario: demanda de km</label>
        <p-select inputId="py-dem" [options]="variaciones" optionLabel="label" optionValue="value" [ngModel]="demanda()" (ngModelChange)="cambiar({ demanda: $event })" appendTo="body" />
      </div>
      <div class="flex flex-column gap-1">
        <label class="text-sm font-medium" for="py-pre">Escenario: precio del combustible</label>
        <p-select inputId="py-pre" [options]="variaciones" optionLabel="label" optionValue="value" [ngModel]="precio()" (ngModelChange)="cambiar({ precio: $event })" appendTo="body" />
      </div>
    </div>

    @if (error()) { <p-message severity="error" styleClass="mb-3 w-full">{{ error() }}</p-message> }
    @if (cargando() && !datos()) { <p class="text-center text-color-secondary p-4"><i class="pi pi-spin pi-spinner mr-2"></i>Calculando…</p> }

    @if (datos(); as d) {
      @for (a of d.advertencias; track a) {
        <p-message severity="warn" styleClass="mb-2 w-full">{{ a }}</p-message>
      }

      <!-- Indicadores -->
      <div class="grid mt-1">
        <div class="col-12 md:col-6 xl:col-3">
          <p-card>
            <div class="text-color-secondary text-sm"><i class="pi pi-map-marker mr-1"></i>Kilómetros</div>
            <div class="text-3xl font-bold my-1">{{ n(d.km.central) }} km</div>
            <small class="text-color-secondary">Rango probable: {{ n(d.km.bajo) }} – {{ n(d.km.alto) }}</small>
          </p-card>
        </div>
        <div class="col-12 md:col-6 xl:col-3">
          <p-card>
            <div class="text-color-secondary text-sm"><i class="pi pi-bolt mr-1"></i>Combustible</div>
            @if (d.litros; as l) {
              <div class="text-3xl font-bold my-1">{{ n(l.central) }} L</div>
              <small class="text-color-secondary">Rango probable: {{ n(l.bajo) }} – {{ n(l.alto) }}</small>
              @if (d.coberturaCombustiblePct < 100) {
                <div><small class="text-orange-500">Cubre el {{ d.coberturaCombustiblePct }} % de los km (faltan rendimientos)</small></div>
              }
            } @else {
              <div class="my-2 text-sm">Cargá el rendimiento (km/l) de los camiones en “Parámetros”.</div>
            }
          </p-card>
        </div>
        <div class="col-12 md:col-6 xl:col-3">
          <p-card>
            <div class="text-color-secondary text-sm"><i class="pi pi-dollar mr-1"></i>Costo de combustible</div>
            @if (d.costo; as c) {
              <div class="text-3xl font-bold my-1">{{ pesos(c.central) }}</div>
              <small class="text-color-secondary">Rango: {{ pesos(c.bajo) }} – {{ pesos(c.alto) }}</small>
              <div><small class="text-color-secondary">a {{ pesos(d.parametros.precioLitro * d.escenario.precioCombustible) }} el litro</small></div>
            } @else {
              <div class="my-2 text-sm">Sin datos de rendimiento no se calcula el costo.</div>
            }
          </p-card>
        </div>
        <div class="col-12 md:col-6 xl:col-3">
          <p-card>
            <div class="text-color-secondary text-sm"><i class="pi pi-wrench mr-1"></i>Services en el período</div>
            <div class="text-3xl font-bold my-1">{{ d.serviciosEnHorizonte }}</div>
            <small class="text-color-secondary">
              Uso medio de la flota: {{ d.capacidad.usoMedioPct }} % de {{ d.capacidad.horasDisponibles }} h/semana
            </small>
          </p-card>
        </div>
      </div>

      <!-- Gráfico principal -->
      <p-card styleClass="mb-3">
        <ng-template #title>Kilómetros por semana: real y proyectado</ng-template>
        <p-chart type="line" [data]="grafico()" [options]="opcionesGrafico()" height="340px" />
        <small class="text-color-secondary">
          Línea azul: lo que pasó. Línea naranja punteada: lo proyectado. Zona sombreada: rango probable (80 % de las veces la realidad cae adentro).
          Son km planificados por el ruteo, no lecturas de odómetro.
        </small>
      </p-card>

      <!-- Camiones -->
      <p-card styleClass="mb-3">
        <ng-template #title>Por camión</ng-template>
        <p-table [value]="d.camiones" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr>
              <th>Camión</th>
              <th class="text-right">Participación</th>
              <th class="text-right">Km proyectados</th>
              <th class="text-right">Combustible</th>
              <th>Desde el último service</th>
              <th>Próximo service</th>
            </tr>
          </ng-template>
          <ng-template #body let-c>
            <tr>
              <td>
                {{ c.nombre }}
                @for (nota of c.notas; track nota) { <div><small class="text-orange-500">{{ nota }}</small></div> }
              </td>
              <td class="text-right">{{ c.participacionPct }} %</td>
              <td class="text-right">{{ n(c.km.central) }}</td>
              <td class="text-right">
                @if (c.combustible) { {{ n(c.combustible.litros.central) }} L<br /><small class="text-color-secondary">{{ pesos(c.combustible.costo.central) }}</small> } @else { — }
              </td>
              <td style="min-width: 12rem">
                @if (c.intervaloServiceKm > 0) {
                  <p-progressbar [value]="avanceService(c.kmDesdeService, c.intervaloServiceKm)" [showValue]="false" styleClass="mb-1" />
                  <small class="text-color-secondary">{{ n(c.kmDesdeService) }} de {{ n(c.intervaloServiceKm) }} km</small>
                } @else { — }
              </td>
              <td>
                @if (c.services.length > 0) {
                  <strong>{{ ventanaService(c.services[0]) }}</strong>
                  @if (c.services.length > 1) { <div><small class="text-color-secondary">y {{ c.services.length - 1 }} más en el período</small></div> }
                } @else if (c.participacionPct > 0 && c.intervaloServiceKm > 0) {
                  <span class="text-color-secondary">No llega dentro del período</span>
                } @else { — }
              </td>
            </tr>
          </ng-template>
        </p-table>
        <small class="text-color-secondary">
          El optimizador reparte la carga entre camiones, por eso se proyecta la flota completa y se la reparte según la participación de cada uno en las últimas 12 semanas.
          Las fechas de service son una ventana: “temprano” si se usa más de lo previsto, “tarde” si se usa menos.
        </small>
      </p-card>

      <!-- Capacidad -->
      <p-card styleClass="mb-3">
        <ng-template #title>Capacidad de la flota</ng-template>
        @if (d.capacidad.semanasSobreUmbral.length === 0) {
          <p-tag severity="success" value="Alcanza" />
          <span class="ml-2">Ninguna semana supera el {{ pct(d.capacidad.umbral) }} % de las horas disponibles ({{ d.capacidad.horasDisponibles }} h/semana).</span>
        } @else {
          <p-tag severity="warn" [value]="d.capacidad.semanasSobreUmbral.length + ' semana(s) al límite'" />
          <span class="ml-2">
            Superan el {{ pct(d.capacidad.umbral) }} % de las horas disponibles. La primera: semana del {{ fecha(d.capacidad.semanasSobreUmbral[0].semana) }}
            ({{ d.capacidad.semanasSobreUmbral[0].usoPct }} % de uso; hasta {{ d.capacidad.semanasSobreUmbral[0].usoAltoPct }} % en el peor caso).
          </span>
        }
      </p-card>

      <ng-template #botonInforme>
        <p-button label="Informe ejecutivo (PDF)" icon="pi pi-file-pdf" severity="secondary" [outlined]="true"
          [loading]="descargando()" (onClick)="descargarInforme()"
          pTooltip="Historia, proyección, escenarios, recomendaciones y una guía para presentarlo en una reunión" />
      </ng-template>

      <!-- Análisis con IA -->
      <p-card styleClass="mb-3">
        <ng-template #title><i class="pi pi-sparkles mr-2"></i>Análisis con IA</ng-template>
        @if (!analisis()) {
          <p class="mt-0 text-color-secondary">
            La IA interpreta la proyección y escenarios como temporada alta o suba del combustible (calculados por el sistema) y redacta hallazgos y recomendaciones.
          </p>
          @if (puedeGenerar) {
            <div class="flex gap-2 flex-wrap">
              <p-button label="Generar análisis" icon="pi pi-sparkles" [loading]="analizando()" (onClick)="generarAnalisis()" />
              <ng-container *ngTemplateOutlet="botonInforme" />
            </div>
          } @else {
            <small class="text-color-secondary">Tu rol no puede generar el análisis.</small>
          }
          @if (errorIa()) { <p-message severity="error" styleClass="mt-2 w-full">{{ errorIa() }}</p-message> }
        } @else {
          @if (analisis(); as a) {
            <div class="flex align-items-center gap-2 mb-2 flex-wrap">
              @if (a.origen === 'ia') { <p-tag severity="info" [value]="'Generado por IA · ' + a.modelo" /> }
              @else { <p-tag severity="secondary" value="Análisis por reglas (sin IA)" /> }
              <p-button [label]="a.origen === 'ia' ? 'Volver a generar' : 'Reintentar con IA'" icon="pi pi-refresh" [text]="true" size="small"
                [loading]="analizando()" (onClick)="generarAnalisis(true)" />
              <span class="flex-1"></span>
              <ng-container *ngTemplateOutlet="botonInforme" />
            </div>
            @if (a.nota) { <p-message severity="info" styleClass="mb-2 w-full">{{ a.nota }}</p-message> }
            @if (errorIa()) { <p-message severity="error" styleClass="mb-2 w-full">{{ errorIa() }}</p-message> }

            <p class="mt-0">{{ a.resumen }}</p>

            @if (a.hallazgos.length) {
              <h4 class="mb-2">Hallazgos</h4>
              <ul class="mt-0 pl-4">@for (h of a.hallazgos; track h) { <li class="mb-1">{{ h }}</li> }</ul>
            }
            @if (a.recomendaciones.length) {
              <h4 class="mb-2">Recomendaciones</h4>
              <div class="flex flex-column gap-2 mb-3">
                @for (r of a.recomendaciones; track r.accion) {
                  <div class="flex align-items-start gap-2">
                    <p-tag [severity]="severidad(r.prioridad)" [value]="r.prioridad" />
                    <div><strong>{{ r.accion }}</strong><div class="text-color-secondary text-sm">{{ r.motivo }}</div></div>
                  </div>
                }
              </div>
            }
            @if (a.escenarios.length) {
              <h4 class="mb-2">Escenarios evaluados</h4>
              <p-table [value]="a.escenarios" styleClass="p-datatable-sm" [scrollable]="true">
                <ng-template #header>
                  <tr><th>Escenario</th><th class="text-right">Demanda</th><th class="text-right">Combustible $/L</th><th class="text-right">Km</th><th class="text-right">Costo</th><th class="text-right">Services</th><th class="text-right">Uso flota</th></tr>
                </ng-template>
                <ng-template #body let-e>
                  <tr>
                    <td>{{ e.nombre }}@if (e.justificacion) { <div><small class="text-color-secondary">{{ e.justificacion }}</small></div> }</td>
                    <td class="text-right">{{ variacion(e.demanda) }}</td>
                    <td class="text-right">{{ variacion(e.precioCombustible) }}</td>
                    <td class="text-right">{{ n(e.resultado.km.central) }}</td>
                    <td class="text-right">{{ e.resultado.costoPesos ? pesos(e.resultado.costoPesos.central) : '—' }}</td>
                    <td class="text-right">{{ e.resultado.servicios }}</td>
                    <td class="text-right">{{ e.resultado.usoMedioFlotaPct }} %</td>
                  </tr>
                </ng-template>
              </p-table>
              <small class="text-color-secondary">Estos números los calcula el sistema; la IA solo los interpreta.</small>
            }
            @if (a.riesgos.length) {
              <h4 class="mb-2 mt-3">Limitaciones y riesgos</h4>
              <ul class="mt-0 pl-4">@for (r of a.riesgos; track r) { <li class="mb-1 text-color-secondary">{{ r }}</li> }</ul>
            }
          }
        }
      </p-card>

      <!-- Cómo se calculó -->
      <p-panel header="¿Qué tan confiable es esta proyección?" [toggleable]="true" [collapsed]="true" styleClass="mb-4">
        <p class="mt-0">{{ d.modelo.motivo }}</p>
        <p-table [value]="d.modelo.backtests" styleClass="p-datatable-sm">
          <ng-template #header>
            <tr><th>Modelo probado</th><th class="text-right">Error en las últimas {{ d.modelo.backtests[0]?.semanas }} semanas</th><th class="text-right">Sesgo</th><th></th></tr>
          </ng-template>
          <ng-template #body let-b>
            <tr>
              <td>{{ nombreModelo(b.modelo) }}</td>
              <td class="text-right">{{ b.errorPct }} %</td>
              <td class="text-right">{{ b.sesgoPct > 0 ? '+' : '' }}{{ b.sesgoPct }} %</td>
              <td>@if (b.modelo === d.modelo.elegido) { <p-tag value="elegido" /> }</td>
            </tr>
          </ng-template>
        </p-table>
        @if (graficoValidacion().datasets.length) {
          <h4 class="mb-2">Cómo se habría equivocado: lo proyectado vs. lo que pasó</h4>
          <p-chart type="line" [data]="graficoValidacion()" [options]="opcionesValidacion()" height="240px" />
        }
        <small class="text-color-secondary">
          Validación (backtesting): se esconden las últimas semanas, se proyectan usando solo lo anterior y se comparan con la realidad.
          “Error” es el desvío total sobre el total real; “sesgo” positivo significa que el modelo tiende a sobrestimar.
        </small>
      </p-panel>
    }

    <app-proyecciones-config [(visible)]="configAbierta" (guardado)="recargar()" />
  `,
})
export class ProyeccionesComponent implements OnInit {
  private readonly service = inject(ProyeccionService);
  private readonly auth = inject(AuthService);

  protected readonly horizontes = HORIZONTES;
  protected readonly variaciones = VARIACIONES;
  protected readonly puedeConfigurar = this.auth.can('proyeccion:config');
  protected readonly puedeGenerar = this.auth.can('proyeccion:generate');

  protected readonly horizonte = signal(26);
  protected readonly demanda = signal(1);
  protected readonly precio = signal(1);

  protected readonly datos = signal<Proyeccion | null>(null);
  protected readonly cargando = signal(false);
  protected readonly error = signal('');
  protected readonly analisis = signal<AnalisisIa | null>(null);
  protected readonly analizando = signal(false);
  protected readonly descargando = signal(false);
  protected readonly errorIa = signal('');
  protected readonly configAbierta = signal(false);

  private readonly texto = this.leerCss('--p-text-color', '#334155');
  private readonly textoSecundario = this.leerCss('--p-text-muted-color', '#64748b');
  private readonly lineas = this.leerCss('--p-content-border-color', '#e2e8f0');

  protected readonly grafico = computed(() => {
    const d = this.datos();
    if (!d) return { labels: [], datasets: [] };
    const hist = d.serieKm.historia.slice(-SEMANAS_DE_HISTORIA_EN_GRAFICO);
    const semHist = d.semanas.historia.slice(-SEMANAS_DE_HISTORIA_EN_GRAFICO);
    const hueco = (n: number) => new Array<number | null>(n).fill(null);
    const ultimo = hist.length - 1;
    const real = [...hist, ...hueco(d.semanas.futuras.length)];
    // la proyección arranca en el último dato real para que las líneas se unan
    const proy = [...hueco(ultimo), hist[ultimo], ...d.serieKm.central];
    const alto = [...hueco(ultimo), hist[ultimo], ...d.serieKm.alto];
    const bajo = [...hueco(ultimo), hist[ultimo], ...d.serieKm.bajo];
    return {
      labels: [...semHist, ...d.semanas.futuras].map((s) => this.fecha(s)),
      datasets: [
        { label: 'Real', data: real, borderColor: AZUL, backgroundColor: AZUL, borderWidth: 2, pointRadius: 0, pointHoverRadius: 5, pointHitRadius: 12, tension: 0.2 },
        { label: 'Proyección', data: proy, borderColor: NARANJA, backgroundColor: NARANJA, borderWidth: 2, borderDash: [6, 4], pointRadius: 0, pointHoverRadius: 5, pointHitRadius: 12, tension: 0.2 },
        // La banda se arma con dos líneas invisibles; la de abajo se rellena hasta la de arriba.
        { label: 'Rango probable (80 %)', data: alto, borderWidth: 0, pointRadius: 0, pointHitRadius: 0, backgroundColor: NARANJA + '26', fill: '+1' },
        { label: '', data: bajo, borderWidth: 0, pointRadius: 0, pointHitRadius: 0, fill: false },
      ],
    };
  });

  protected readonly opcionesGrafico = computed(() => ({
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: { position: 'bottom', labels: { usePointStyle: true, color: this.texto, filter: (i: { text: string }) => i.text !== '' } },
      tooltip: {
        filter: (i: { dataset: { label?: string } }) => !!i.dataset.label,
        callbacks: {
          title: (items: { label: string }[]) => `Semana del ${items[0].label}`,
          label: (c: { dataset: { label?: string }; parsed: { y: number | null } }) => (c.parsed.y == null ? '' : `${c.dataset.label}: ${this.n(c.parsed.y)} km`),
        },
      },
    },
    scales: {
      x: { grid: { display: false }, ticks: { color: this.textoSecundario, maxTicksLimit: 12, maxRotation: 0 } },
      y: { beginAtZero: true, grid: { color: this.lineas }, ticks: { color: this.textoSecundario }, title: { display: true, text: 'km por semana', color: this.textoSecundario } },
    },
  }));

  protected readonly graficoValidacion = computed(() => {
    const d = this.datos();
    const b = d?.modelo.backtests.find((x) => x.modelo === d.modelo.elegido);
    if (!b) return { labels: [], datasets: [] };
    return {
      labels: b.puntos.map((p) => this.fecha(p.semana)),
      datasets: [
        { label: 'Lo que pasó', data: b.puntos.map((p) => p.real), borderColor: AZUL, backgroundColor: AZUL, borderWidth: 2, pointRadius: 3, tension: 0.2 },
        { label: 'Lo que se había proyectado', data: b.puntos.map((p) => p.pred), borderColor: NARANJA, backgroundColor: NARANJA, borderWidth: 2, borderDash: [6, 4], pointRadius: 3, tension: 0.2 },
      ],
    };
  });

  protected readonly opcionesValidacion = computed(() => ({
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    plugins: { legend: { position: 'bottom', labels: { usePointStyle: true, color: this.texto } } },
    scales: {
      x: { grid: { display: false }, ticks: { color: this.textoSecundario, maxRotation: 0 } },
      y: { beginAtZero: true, grid: { color: this.lineas }, ticks: { color: this.textoSecundario } },
    },
  }));

  ngOnInit(): void {
    this.recargar();
  }

  protected cambiar(c: { horizonte?: number; demanda?: number; precio?: number }): void {
    if (c.horizonte) this.horizonte.set(c.horizonte);
    if (c.demanda) this.demanda.set(c.demanda);
    if (c.precio) this.precio.set(c.precio);
    this.analisis.set(null); // el análisis corresponde a los parámetros con los que se pidió
    this.errorIa.set('');
    this.recargar();
  }

  protected recargar(): void {
    this.cargando.set(true);
    this.error.set('');
    this.service.proyectar({ horizonte: this.horizonte(), demanda: this.demanda(), precio: this.precio() }).subscribe({
      next: (d) => {
        this.datos.set(d);
        this.cargando.set(false);
      },
      error: (e) => {
        this.cargando.set(false);
        this.datos.set(null);
        const m = e?.error?.message;
        this.error.set(Array.isArray(m) ? m.join(' · ') : (m ?? 'No se pudo calcular la proyección.'));
      },
    });
  }

  /** @param forzar true = "Volver a generar" / "Reintentar": el backend ignora su caché y consulta de nuevo a la IA. */
  protected generarAnalisis(forzar = false): void {
    this.analizando.set(true);
    this.errorIa.set('');
    this.service.analizar({ horizonte: this.horizonte(), demanda: this.demanda(), precio: this.precio(), forzar }).subscribe({
      next: (r) => {
        this.analisis.set(r.analisis);
        this.analizando.set(false);
      },
      error: (e) => {
        this.analizando.set(false);
        const m = e?.error?.message;
        this.errorIa.set(Array.isArray(m) ? m.join(' · ') : (m ?? 'No se pudo generar el análisis.'));
      },
    });
  }

  /** Informe ejecutivo con los parámetros que se están viendo (usa el análisis en caché si ya se generó). */
  protected descargarInforme(): void {
    this.descargando.set(true);
    this.errorIa.set('');
    this.service.reporte({ horizonte: this.horizonte(), demanda: this.demanda(), precio: this.precio() }).subscribe({
      next: (blob) => {
        descargarArchivo(blob, nombreConFecha('informe-ejecutivo'));
        this.descargando.set(false);
      },
      // la respuesta de error llega como Blob (se pidió un PDF): se muestra un mensaje genérico
      error: () => {
        this.descargando.set(false);
        this.errorIa.set('No se pudo generar el informe ejecutivo.');
      },
    });
  }

  // ---------- formato ----------

  protected n(v: number): string {
    return Math.round(v).toLocaleString('es-AR');
  }
  protected pesos(v: number): string {
    return '$ ' + Math.round(v).toLocaleString('es-AR');
  }
  protected pct(v: number): number {
    return Math.round(v * 100);
  }
  /** "2026-11-23" -> "23/11" */
  protected fecha(iso: string): string {
    const [, m, d] = iso.split('-');
    return d ? `${d}/${m}` : iso;
  }
  protected variacion(v: number): string {
    const p = Math.round((v - 1) * 100);
    return p === 0 ? 'Sin cambio' : `${p > 0 ? '+' : ''}${p} %`;
  }
  protected avanceService(km: number, intervalo: number): number {
    return Math.min(100, Math.round((km / intervalo) * 100));
  }
  protected ventanaService(e: EventoService): string {
    const base = `semana del ${this.fecha(e.semana)}`;
    if (e.semanaTemprana === e.semana && (e.semanaTardia === null || e.semanaTardia === e.semana)) return base;
    return `${base} (entre ${this.fecha(e.semanaTemprana)} y ${e.semanaTardia ? this.fecha(e.semanaTardia) : 'después del período'})`;
  }
  protected nombreModelo(m: Backtest['modelo']): string {
    return NOMBRE_MODELO[m];
  }
  protected severidad(p: 'alta' | 'media' | 'baja'): 'danger' | 'warn' | 'info' {
    return p === 'alta' ? 'danger' : p === 'media' ? 'warn' : 'info';
  }

  private leerCss(variable: string, respaldo: string): string {
    return getComputedStyle(document.documentElement).getPropertyValue(variable).trim() || respaldo;
  }
}
