import { Routes } from '@angular/router';
import { PublicLayoutComponent } from './layouts/public-layout/public-layout.component';
import { PrivateLayoutComponent } from './layouts/private-layout/private-layout.component';
import { authGuard } from './guards/auth.guard';
import { permissionGuard } from './guards/permission.guard';
import { PERMISOS } from './helpers/permisos.constants';

const PEDIDOS_ACCESO = [
  PERMISOS.PEDIDO_VIEW, PERMISOS.PEDIDO_VIEW_ALL,
  PERMISOS.PEDIDO_APPROVE, PERMISOS.PEDIDO_REJECT, PERMISOS.PEDIDO_PREPARE, PERMISOS.PEDIDO_ROUTE,
];

export const routes: Routes = [
  {
    path: '',
    component: PublicLayoutComponent,
    children: [
      { path: '', redirectTo: 'login', pathMatch: 'full' },
      {
        path: 'login',
        loadComponent: () =>
          import('./view/login/login.component').then((m) => m.LoginComponent),
      },
      {
        path: 'forgot-password',
        loadComponent: () =>
          import('./view/passForgot/forgot-password.component').then((m) => m.ForgotPasswordComponent),
      },
      {
        path: 'reset-password',
        loadComponent: () =>
          import('./view/passReset/reset-password.component').then((m) => m.ResetPasswordComponent),
      },
    ],
  },

  {
    path: '',
    component: PrivateLayoutComponent,
    canActivate: [authGuard],
    children: [
      {
        path: 'dashboard',
        loadComponent: () => import('./view/dashboard/dashboard.component').then(m => m.DashboardComponent)
      },
      {
        path: 'empleados',
        loadComponent: () => import('./view/empleados/empleados.component').then(m => m.EmpleadosComponent),
        canActivate: [permissionGuard],
        data: { permissions: [PERMISOS.EMPLEADO_VIEW] }
      },
      {
        path: 'clientes',
        loadComponent: () => import('./view/clientes/clientes.component').then(m => m.ClientesComponent),
        canActivate: [permissionGuard],
        data: { permissions: [PERMISOS.CLIENTE_VIEW] }
      },
      {
        path: 'articulos',
        loadComponent: () => import('./view/articulos/articulos.component').then(m => m.ArticulosComponent),
        canActivate: [permissionGuard],
        data: { permissions: [PERMISOS.ARTICULO_VIEW] }
      },
      {
        path: 'marcas',
        loadComponent: () => import('./view/marca/marcas.component').then(m => m.MarcasComponent),
        canActivate: [permissionGuard],
        data: { permissions: [PERMISOS.MARCA_VIEW] }
      },
      {
        path: 'roles',
        loadComponent: () => import('./view/roles/roles.component').then(m => m.RolesComponent),
        canActivate: [permissionGuard],
        data: { permissions: [PERMISOS.ROL_MANAGE] }
      },
      {
        path: 'pedidos',
        loadComponent: () => import('./view/pedido/pedidos.component').then(m => m.PedidosComponent),
        canActivate: [permissionGuard],
        data: { permissions: PEDIDOS_ACCESO }
      },
      {
        path: 'plan-rutas',
        loadComponent: () => import('./view/plan-ruta/plan-ruta-list.component').then((m) => m.PlanRutaListComponent),
        canActivate: [permissionGuard],
        data: { permissions: [PERMISOS.PLANRUTA_VIEW] },
        },
      {
        path: 'plan-rutas/:id',
        loadComponent: () => import('./view/plan-ruta/plan-ruta-detalle.component').then((m) => m.PlanRutaDetalleComponent),
        canActivate: [permissionGuard],
        data: { permissions: [PERMISOS.PLANRUTA_VIEW] },
      },
      {
        path: 'mi-ruta',
        loadComponent: () => import('./view/mi-ruta/mi-ruta.component').then((m) => m.MiRutaComponent),
        canActivate: [permissionGuard],
        data: { permissions: [PERMISOS.ENVIO_VIEW_OWN] },
      },
      {
        path: 'deposito',
        loadComponent: () => import('./view/deposito/deposito.component').then((m) => m.DepositoComponent),
        canActivate: [permissionGuard],
        data: { permissions: [PERMISOS.PEDIDO_PREPARE] },
      },
      {
        path: 'camiones',
        loadComponent: () => import('./view/camiones/camiones.component').then((m) => m.CamionesComponent),
        canActivate: [permissionGuard],
        data: { permissions: [PERMISOS.CAMION_VIEW] },
      },
      {
        path: 'reabastecimiento',
        loadComponent: () => import('./view/reabastecimiento/reabastecimiento.component').then((m) => m.ReabastecimientoComponent),
        canActivate: [permissionGuard],
        data: { permissions: [PERMISOS.STOCK_VIEW] },
      },
      {
        path: 'proyecciones',
        loadComponent: () => import('./view/proyecciones/proyecciones.component').then((m) => m.ProyeccionesComponent),
        canActivate: [permissionGuard],
        data: { permissions: [PERMISOS.PROYECCION_VIEW] },
      },
    ],
  },

  { path: '**', redirectTo: 'dashboard' },
];