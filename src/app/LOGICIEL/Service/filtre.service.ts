// filtre.service.ts - Version corrigée
import { Injectable } from '@angular/core';
import { HttpClient, HttpParams, HttpHeaders } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { map, catchError } from 'rxjs/operators';
import { environment } from '../../../environments/environment.prod';
import { AuthService } from '../PAGES/Auth/auth.service';

@Injectable({
  providedIn: 'root'
})
export class FiltreService {
  private API_URL = `${environment.apiUrl}`;

  constructor(
    private http: HttpClient,
    private authService: AuthService
  ) {}

  // ========== MÉTHODES GÉNÉRIQUES ==========

  /**
   * Effectue une requête HTTP avec filtrage automatique par filiale
   */
  makeFilteredRequest<T>(
    endpoint: string, 
    customParams: HttpParams = new HttpParams(),
    method: string = 'GET',
    body?: any
  ): Observable<T> {
    // Ajouter le filtre par filiale si nécessaire
    let params = this.authService.getFilteredRequestParams(customParams);
    const headers = this.authService.getFilteredHeaders();

    const options = {
      headers: headers,
      params: params,
      observe: 'response' as const
    };

    let request: Observable<any>;
    
    switch (method.toUpperCase()) {
      case 'GET':
        request = this.http.get(`${this.API_URL}/${endpoint}`, options);
        break;
      case 'POST':
        request = this.http.post(`${this.API_URL}/${endpoint}`, body, options);
        break;
      case 'PUT':
        request = this.http.put(`${this.API_URL}/${endpoint}`, body, options);
        break;
      case 'DELETE':
        request = this.http.delete(`${this.API_URL}/${endpoint}`, options);
        break;
      default:
        request = this.http.get(`${this.API_URL}/${endpoint}`, options);
    }

    return request.pipe(
      map(response => {
        const responseData = response.body;
        
        // Gestion des différentes structures de réponse
        if (!responseData) {
          return null as T;
        }

        // Si c'est une réponse standard avec code
        if (responseData.code !== undefined) {
          if (responseData.code === 200 || responseData.code === 201) {
            return responseData.data as T;
          } else {
            throw new Error(responseData.description || responseData.message || 'Erreur API');
          }
        }

        // Si c'est directement un tableau
        if (Array.isArray(responseData)) {
          // Filtrer par filiale si nécessaire
          if (this.authService.shouldFilterByFiliale()) {
            return this.authService.filterByUserFiliale(responseData) as T;
          }
          return responseData as T;
        }

        // Sinon retourner la réponse telle quelle
        return responseData as T;
      }),
      catchError(error => {
        console.error(`Erreur ${method} ${endpoint}:`, error);
        return throwError(() => this.handleError(error));
      })
    );
  }

  /**
   * Version simplifiée pour les requêtes GET
   */
  getFiltered<T>(endpoint: string, params?: any): Observable<T> {
    let httpParams = new HttpParams();
    
    if (params) {
      Object.keys(params).forEach(key => {
        if (params[key] !== null && params[key] !== undefined) {
          if (Array.isArray(params[key])) {
            params[key].forEach((value: any) => {
              httpParams = httpParams.append(key, value.toString());
            });
          } else {
            httpParams = httpParams.set(key, params[key].toString());
          }
        }
      });
    }

    return this.makeFilteredRequest<T>(endpoint, httpParams);
  }

  /**
   * Version simplifiée pour les requêtes POST
   */
  postFiltered<T>(endpoint: string, body: any): Observable<T> {
    return this.makeFilteredRequest<T>(endpoint, new HttpParams(), 'POST', body);
  }

  /**
   * Version simplifiée pour les requêtes PUT
   */
  putFiltered<T>(endpoint: string, body: any, id?: string): Observable<T> {
    const fullEndpoint = id ? `${endpoint}/${id}` : endpoint;
    return this.makeFilteredRequest<T>(fullEndpoint, new HttpParams(), 'PUT', body);
  }

  /**
   * Version simplifiée pour les requêtes DELETE
   */
  deleteFiltered<T>(endpoint: string, id: string): Observable<T> {
    const fullEndpoint = `${endpoint}/${id}`;
    return this.makeFilteredRequest<T>(fullEndpoint, new HttpParams(), 'DELETE');
  }

  private handleError(error: any): any {
    if (error.error instanceof ErrorEvent) {
      // Erreur côté client
      console.error('Erreur côté client:', error.error.message);
      return {
        code: 0,
        message: `Erreur réseau: ${error.error.message}`,
        data: null
      };
    } else {
      // Erreur côté serveur
      console.error(`Code d'erreur: ${error.status}, Message: ${error.error?.message || error.message}`);
      
      let errorMessage = 'Une erreur est survenue';
      if (error.status === 401) {
        errorMessage = 'Session expirée';
      } else if (error.status === 403) {
        errorMessage = 'Accès refusé';
      } else if (error.status === 404) {
        errorMessage = 'Ressource non trouvée';
      } else if (error.status === 409) {
        errorMessage = 'Conflit de données';
      } else if (error.status === 500) {
        errorMessage = 'Erreur interne du serveur';
      }

      return {
        code: error.status || 500,
        message: errorMessage,
        data: error.error || null
      };
    }
  }

  // ========== ENDPOINTS CLIENTS (SIMPLIFIES) ==========

  getClientsByFilialeAndStatus(
    status: string,
    page: number = 0,
    size: number = 10
  ): Observable<any> {
    const params = {
      status: status,
      page: page.toString(),
      size: size.toString()
    };

    return this.getFiltered<any>('clients/search/findByFilialeNomAndStatusOrderByIdDesc', params);
  }

  getClientsByStatus(
    status: string,
    page: number = 0,
    size: number = 10
  ): Observable<any> {
    const params = {
      status: status,
      page: page.toString(),
      size: size.toString()
    };

    // Si l'utilisateur doit voir uniquement sa filiale, utiliser l'endpoint avec filtre
    if (this.authService.shouldFilterByFiliale()) {
      return this.getClientsByFilialeAndStatus(status, page, size);
    }

    return this.getFiltered<any>('clients/search/findByStatusOrderByIdDesc', params);
  }

  getClientByPublicId(publicId: string): Observable<any> {
    return this.getFiltered<any>('clients/search/findByPublicId', { publicId });
  }

  checkClientExistsByNom(nom: string): Observable<boolean> {
    return this.getFiltered<boolean>('clients/search/existsByNom', { nom });
  }

  // ========== ENDPOINTS PRESTATIONS (SIMPLIFIES) ==========

  getPrestationsByStatus(
    status: string,
    page: number = 0,
    size: number = 10
  ): Observable<any> {
    const params = {
      status: status,
      page: page.toString(),
      size: size.toString()
    };

    // Si l'utilisateur doit voir uniquement sa filiale, utiliser l'endpoint avec filtre
    if (this.authService.shouldFilterByFiliale()) {
      return this.getFiltered<any>('prestations/search/findAllByAgence_Client_Filiale_NomAndStatusOrderByIdDesc', params);
    }

    return this.getFiltered<any>('prestations/search/findByStatusOrderByIdDesc', params);
  }

  getPrestationsByClient(clientPublicId: string): Observable<any[]> {
    return this.getFiltered<any[]>('prestations/search/findPrestationsByClient', { clientPublicId });
  }

  // ========== ENDPOINTS AGENCES ==========

  getAgencesByFiliale(): Observable<any[]> {
    return this.getFiltered<any[]>('agences');
  }

  // ========== ENDPOINTS URGENCES ==========

  getUrgencesByFiliale(): Observable<any[]> {
    return this.getFiltered<any[]>('urgences');
  }
}