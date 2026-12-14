import { Routes } from '@angular/router';
import { roleGuard } from '../../core/auth/auth.guard';
import { EntityConfig } from './entity-config';

/** List, new and detail routes for one master entity. The entity reaches the pages as an input. */
export function recordRoutes(entity: EntityConfig): Routes {
  const data = { entity };
  const listPage = () => import('./record-list-page').then((m) => m.RecordListPage);
  const formPage = () => import('./record-form-page').then((m) => m.RecordFormPage);
  const importPage = () => import('./record-import-page').then((m) => m.RecordImportPage);
  return [
    { path: '', title: `${entity.plural} · MasterHub`, loadComponent: listPage, data },
    {
      path: 'new',
      title: `New ${entity.label.toLowerCase()} · MasterHub`,
      canActivate: [roleGuard('ANALYST')],
      loadComponent: formPage,
      data,
    },
    {
      path: 'import',
      title: `Import ${entity.plural.toLowerCase()} · MasterHub`,
      canActivate: [roleGuard('ANALYST')],
      loadComponent: importPage,
      data,
    },
    { path: ':id', title: `${entity.label} · MasterHub`, loadComponent: formPage, data },
  ];
}
