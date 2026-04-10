import { Injectable } from '@angular/core';
import { Router, CanActivate, ActivatedRouteSnapshot } from '@angular/router';
import { AuthService } from '../auth.service';

@Injectable({
  providedIn: 'root'
})
export class PermissionGuard implements CanActivate {
  
  constructor(
    private authService: AuthService,
    private router: Router
  ) {}

  canActivate(route: ActivatedRouteSnapshot): boolean {
    const requiredPermissions = route.data['permissions'] as string[];
    
    if (requiredPermissions && requiredPermissions.length > 0) {
      const hasPermission = this.authService.hasPermissions(requiredPermissions);
      
      if (!hasPermission) {
        console.warn(`Accès refusé. Permissions requises: ${requiredPermissions.join(', ')}`);
        this.router.navigate(['/accueil/access-denied']);
        return false;
      }
    }

    return true;
  }
}