import { Injectable } from '@angular/core';
import { Router, CanActivate, ActivatedRouteSnapshot } from '@angular/router';
import { AuthService } from './auth.service';

@Injectable({
  providedIn: 'root'
})
export class RoleGuard implements CanActivate {
  
  constructor(
    private authService: AuthService,
    private router: Router
  ) {}

  canActivate(route: ActivatedRouteSnapshot): boolean {
    const requiredRoles = route.data['roles'] as string[];
    
    if (requiredRoles && requiredRoles.length > 0) {
      const hasRole = this.authService.hasAnyRole(requiredRoles);
      
      if (!hasRole) {
        console.warn(`Accès refusé. Rôles requis: ${requiredRoles.join(', ')}`);
        console.log(`Rôle actuel: ${this.authService.getUserRole()}`);
        this.router.navigate(['/accueil/access-denied']);
        return false;
      }
    }

    return true;
  }
}