import { Routes } from '@angular/router';
import { LoginComponent } from './pages/login/login';
import { CompendiumComponent } from './pages/compendium/compendium';
import { CategoryDetailComponent } from './pages/compendium/category-detail';
import { CollectionComponent } from './pages/collection/collection';
import { SessionPlannerComponent } from './pages/session-planner/session-planner';
import { privateAreaGuard } from './guards/private-area.guard';

export const routes: Routes = [
  { path: '', redirectTo: '/login', pathMatch: 'full' },
  { path: 'login', component: LoginComponent },
  { path: 'compendium', component: CompendiumComponent },
  { path: 'compendium/:category', component: CategoryDetailComponent },
  { path: 'compendium/:category/:subcategory', component: CategoryDetailComponent },
  { path: 'compendium/:category/:subcategory/:item', component: CategoryDetailComponent },
  { path: 'collection', component: CollectionComponent, canActivate: [privateAreaGuard] },
  { path: 'session-planner', component: SessionPlannerComponent, canActivate: [privateAreaGuard] },
  // TODO: Add 404 catch-all route
  // { path: '**', redirectTo: '/login' }
];
