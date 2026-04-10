// filtre-wrapper.service.ts - Version corrigée
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { map, switchMap } from 'rxjs/operators';
import { FiltreService } from './filtre.service';
import { AuthService } from '../PAGES/Auth/auth.service';

@Injectable({
  providedIn: 'root'
})
export class FiltreWrapperService {
  constructor(
    private filtreService: FiltreService,
    private authService: AuthService
  ) {}

  /**
   * Récupère les clients selon le rôle de l'utilisateur
   */
  getClients(status: string = 'ACTIVE', page: number = 0, size: number = 10): Observable<any> {
    const userRole = this.authService.getUserRole().toUpperCase();
    
    if (userRole === 'CE' || userRole === 'SUPPORT') {
      // Pour CE et SUPPORT, utiliser l'endpoint filtré par filiale
      return this.filtreService.getClientsByFilialeAndStatus(status, page, size);
    }
    
    // Pour les autres rôles, utiliser l'endpoint normal
    return this.filtreService.getClientsByStatus(status, page, size);
  }

  /**
   * Récupère les prestations selon le rôle de l'utilisateur
   */
  getPrestations(status: string = 'ACTIVE', page: number = 0, size: number = 10): Observable<any> {
    const userRole = this.authService.getUserRole().toUpperCase();
    
    if (userRole === 'CE' || userRole === 'SUPPORT') {
      // Pour CE et SUPPORT, utiliser l'endpoint filtré par filiale
      return this.filtreService.getPrestationsByStatus(status, page, size);
    }
    
    // Pour les autres rôles, utiliser l'endpoint normal
    return this.filtreService.getPrestationsByStatus(status, page, size);
  }

  /**
   * Récupère les agences selon le rôle de l'utilisateur
   */
  getAgences(): Observable<any[]> {
    return this.filtreService.getAgencesByFiliale();
  }

  /**
   * Récupère les urgences selon le rôle de l'utilisateur
   */
  getUrgences(): Observable<any[]> {
    return this.filtreService.getUrgencesByFiliale();
  }

  /**
   * Méthode générique pour les requêtes filtrées
   */
  request<T>(endpoint: string, method: string = 'GET', params?: any, body?: any): Observable<T> {
    const userRole = this.authService.getUserRole().toUpperCase();
    
    // Si l'utilisateur est limité, s'assurer que les paramètres incluent le filtre de filiale
    if ((userRole === 'CE' || userRole === 'SUPPORT') && method === 'GET') {
      // S'assurer que les paramètres contiennent le filtre de filiale
      const userFiliale = this.authService.getCurrentUserFiliale();
      if (userFiliale) {
        const updatedParams = { ...params, filialeId: userFiliale };
        return this.filtreService.makeFilteredRequest<T>(endpoint, this.objectToHttpParams(updatedParams), method, body);
      }
    }
    
    return this.filtreService.makeFilteredRequest<T>(endpoint, this.objectToHttpParams(params), method, body);
  }

  private objectToHttpParams(obj: any): any {
    if (!obj) return new URLSearchParams();
    
    const params = new URLSearchParams();
    Object.keys(obj).forEach(key => {
      if (obj[key] !== null && obj[key] !== undefined) {
        params.set(key, obj[key].toString());
      }
    });
    return params;
  }
}