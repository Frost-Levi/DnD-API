import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { AuthService } from '../services/auth.service';

export const privateAreaGuard: CanActivateFn = () => {
  const authService = inject(AuthService);
  const router = inject(Router);

  if (authService.canAccessPrivateAreas()) {
    return true;
  }

  if (authService.isGuestMode()) {
    return router.createUrlTree(['/compendium']);
  }

  return router.createUrlTree(['/login']);
};