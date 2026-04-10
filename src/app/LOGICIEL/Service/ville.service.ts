import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Observable, throwError, BehaviorSubject, of } from 'rxjs';
import { catchError, map, tap, finalize } from 'rxjs/operators';
import { Router } from '@angular/router';

import { TokenService } from '../PAGES/Auth/token.service';
import { environment } from '../../../environments/environment.prod';
import { ApiResponse, PageRequest, PaginatedApiResponse, Pays, toBackendRequest, Ville, VilleBackendRequest, VilleRequest } from '../Model/ville';

@Injectable({
  providedIn: 'root'
})
export class VilleService {
  getAllVilles(villes: Ville[]) {
    throw new Error('Method not implemented.');
  }
  private apiUrl = `${environment.apiUrl}/ville`;
  private paysApiUrl = `${environment.apiUrl}/pays`;
  
  private authErrorSubject = new BehaviorSubject<boolean>(false);
  authError$ = this.authErrorSubject.asObservable();
  
  private paginationState = new BehaviorSubject<PageRequest>({
    page: 0,
    size: 10,
    sort: 'id',
    direction: 'desc'
  });
  
  private loadingState = new BehaviorSubject<boolean>(false);
  private currentDataSubject = new BehaviorSubject<PaginatedApiResponse<Ville> | null>(null);
  private paysListSubject = new BehaviorSubject<Pays[]>([]);
  
  paginationState$ = this.paginationState.asObservable();
  loadingState$ = this.loadingState.asObservable();
  currentData$ = this.currentDataSubject.asObservable();
  paysList$ = this.paysListSubject.asObservable();

  constructor(
    private http: HttpClient,
    private router: Router,
    private tokenService: TokenService
  ) {
    console.log('🏙️ VilleService initialisé');
  }

  private getHeaders(): HttpHeaders {
    const token = this.tokenService.getToken();
    
    let headers = new HttpHeaders({
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    });

    if (token) {
      if (this.isTokenExpired()) {
        console.warn('🔴 Token expiré détecté');
        this.handleAuthError('Token expiré');
        return headers;
      }
      
      headers = headers.set('Authorization', `Bearer ${token}`);
    } else {
      console.warn('⚠️ Aucun token d\'authentification trouvé');
    }

    return headers;
  }

  private isTokenExpired(): boolean {
    const token = this.tokenService.getToken();
    if (!token) return true;
    
    try {
      return this.tokenService.isTokenExpired() === true;
    } catch {
      return true;
    }
  }

  private handleAuthError(message: string): void {
    console.error('🔴 Erreur d\'authentification:', message);
    this.authErrorSubject.next(true);
    
    const currentUrl = this.router.url;
    if (!currentUrl.includes('/login')) {
      sessionStorage.setItem('redirectUrl', currentUrl);
    }
    
    setTimeout(() => {
      this.router.navigate(['/login'], {
        queryParams: { 
          expired: 'true',
          redirect: currentUrl,
          service: 'ville'
        }
      });
    }, 500);
  }

  private tryRefreshToken(): Observable<boolean> {
    const refreshToken = this.tokenService.getRefreshToken();
    
    if (!refreshToken) {
      return of(false);
    }

    return this.http.post<any>(`${environment.apiUrl}/auth/refresh-token`, {
      refreshToken: refreshToken
    }).pipe(
      tap(response => {
        if (response?.token) {
          this.tokenService.saveToken(response.token);
          if (response.refreshToken) {
            this.tokenService.saveRefreshToken(response.refreshToken);
          }
        }
      }),
      map(response => !!response?.token),
      catchError(() => {
        this.tokenService.clearAll();
        return of(false);
      })
    );
  }


  /**
   * ✅ Extrait le message d'erreur du backend
   */
  private extractErrorMessage(error: HttpErrorResponse): string {
    if (error.error) {
      // Format du backend: { statusCode: 400, message: "...", details: "..." }
      if (error.error.message) {
        return error.error.message;
      }
      if (error.error.description) {
        return error.error.description;
      }
      if (error.error.error) {
        return error.error.error;
      }
      if (typeof error.error === 'string') {
        return error.error;
      }
    }
    
    // Messages par défaut selon le code HTTP
    switch (error.status) {
      case 0:
        return 'Impossible de se connecter au serveur';
      case 400:
        return 'Données invalides';
      case 401:
        return 'Session expirée';
      case 403:
        return 'Accès refusé';
      case 404:
        return 'Ville non trouvée';
      case 409:
        return 'Cette ville existe déjà';
      case 422:
        return 'Données non valides';
      case 500:
        if (error.error?.message?.includes('getPublicId()') || error.error?.message?.includes('getPays()')) {
          return 'Erreur dans les données de la ville : pays manquant ou invalide';
        }
        return 'Erreur interne du serveur';
      default:
        return error.message || 'Une erreur est survenue';
    }
  }

  /**
   * ✅ Extrait les détails de l'erreur du backend
   */
  private extractErrorDetails(error: HttpErrorResponse): { message: string; details?: string; statusCode?: number } {
    let message = '';
    let details = '';
    let statusCode = error.status;
    
    if (error.error) {
      message = error.error.message || error.error.description || error.error.error || '';
      details = error.error.details || '';
      statusCode = error.error.statusCode || error.status;
    }
    
    if (!message) {
      message = this.extractErrorMessage(error);
    }
    
    return { message, details, statusCode };
  }

  /**
   * ✅ Gestionnaire d'erreur amélioré
   */
  private handleError(error: HttpErrorResponse): Observable<never> {
    console.error('❌ Erreur API VilleService:', error);
    
    // Extraire les informations d'erreur formatées
    const errorInfo = this.extractErrorDetails(error);
    
    console.log('📋 Détails de l\'erreur:', {
      statusCode: errorInfo.statusCode,
      message: errorInfo.message,
      details: errorInfo.details
    });
    
    // Retourner une erreur formatée pour le composant
    return throwError(() => ({
      message: errorInfo.message,
     
    }));
  }

  // ==================== MÉTHODES POUR LES PAYS ====================

  getAllPays(): Observable<Pays[]> {
    console.log('🌍 Récupération de tous les pays pour Ville');
    
    return this.http.get<any>(`${this.paysApiUrl}/allWithoutPagination`, {
      headers: this.getHeaders()
    }).pipe(
      tap(response => {
        console.log('🌍 Réponse pays pour Ville:', response);
        
        let paysList: Pays[] = [];
        
        if (response.code === 200 && response.data) {
          if (response.data.content && Array.isArray(response.data.content)) {
            paysList = response.data.content;
          } else if (Array.isArray(response.data)) {
            paysList = response.data;
          } else if (Array.isArray(response)) {
            paysList = response;
          }
          
          paysList = paysList.filter(p => p && p.publicId && p.libelle);
          this.paysListSubject.next(paysList);
          console.log(`✅ ${paysList.length} pays chargés dans le cache Ville`);
        }
      }),
      map(response => {
        if (response.code === 200 && response.data) {
          let paysList: Pays[] = [];
          
          if (response.data.content && Array.isArray(response.data.content)) {
            paysList = response.data.content;
          } else if (Array.isArray(response.data)) {
            paysList = response.data;
          }
          
          return paysList.filter(p => p && p.publicId && p.libelle);
        } else if (Array.isArray(response)) {
          return response.filter(p => p && p.publicId && p.libelle);
        }
        return [];
      }),
      catchError((error) => {
        console.error('❌ Erreur chargement pays pour Ville:', error);
        
        return this.http.get<any>(`${this.paysApiUrl}/all`, {
          headers: this.getHeaders(),
          params: new HttpParams().set('page', '0').set('size', '1000')
        }).pipe(
          map(fallbackResponse => {
            if (fallbackResponse?.code === 200) {
              let paysList: Pays[] = [];
              
              if (fallbackResponse.data?.content && Array.isArray(fallbackResponse.data.content)) {
                paysList = fallbackResponse.data.content;
              } else if (Array.isArray(fallbackResponse.data)) {
                paysList = fallbackResponse.data;
              }
              
              return paysList.filter(p => p && p.publicId && p.libelle);
            }
            return [];
          }),
          catchError(() => of([]))
        );
      })
    );
  }

  loadPaysCache(): Observable<Pays[]> {
    const cachedPays = this.paysListSubject.value;
    if (cachedPays.length > 0) {
      console.log('🌍 Retour du cache Ville:', cachedPays.length, 'pays');
      return of(cachedPays);
    }
    
    console.log('🌍 Chargement depuis API pour Ville');
    return this.getAllPays();
  }

  getCurrentPaysList(): Pays[] {
    return this.paysListSubject.value;
  }

  clearPaysCache(): void {
    this.paysListSubject.next([]);
  }

  getPaysForSelect(): Observable<Array<{value: string, label: string}>> {
    return this.loadPaysCache().pipe(
      map(paysList => {
        return paysList
          .filter(p => p && p.publicId && p.libelle)
          .map(p => ({
            value: p.publicId,
            label: p.libelle
          }))
          .sort((a, b) => a.label.localeCompare(b.label));
      }),
      catchError(() => {
        return of([
          { value: 'FR', label: 'France' },
          { value: 'MA', label: 'Maroc' },
          { value: 'DZ', label: 'Algérie' },
          { value: 'TN', label: 'Tunisie' },
          { value: 'SN', label: 'Sénégal' }
        ]);
      })
    );
  }

  // ==================== MÉTHODES POUR LES VILLES ====================

  getVillesPaginated(page: number = 0, size: number = 10): Observable<PaginatedApiResponse<Ville>> {
    console.log(`📄 Chargement villes - page ${page + 1}, taille ${size}`);
    
    this.loadingState.next(true);
    
    const params = new HttpParams()
      .set('page', page.toString())
      .set('size', size.toString());
    
    return this.http.get<any>(`${this.apiUrl}/all`, {
      headers: this.getHeaders(),
      params: params
    }).pipe(
      tap(response => {
        console.log('📄 Réponse villes:', response);
        
        if (response.code === 200 && response.data) {
          const cleanedContent = (response.data.content || []).map((ville: any) => {
            const cleanedVille = { ...ville };
            if (!cleanedVille.pays || !cleanedVille.pays.publicId) {
              delete cleanedVille.pays;
            }
            return cleanedVille;
          });
          
          const paginatedResponse: PaginatedApiResponse<Ville> = {
            code: 200,
            data: {
              content: cleanedContent,
              totalElements: response.data.totalElements || 0,
              totalPages: response.data.totalPages || 0,
              size: response.data.size || size,
              number: response.data.number || page,
              first: response.data.first || (page === 0),
              last: response.data.last || false,
              numberOfElements: response.data.numberOfElements || cleanedContent.length,
              empty: response.data.empty || cleanedContent.length === 0
            },
            description: response.description || 'Succès'
          };
          
          this.currentDataSubject.next(paginatedResponse);
        }
      }),
      map(response => {
        if (response.code === 200 && response.data) {
          const cleanedContent = (response.data.content || []).map((ville: any) => {
            const cleanedVille = { ...ville };
            if (!cleanedVille.pays || !cleanedVille.pays.publicId) {
              delete cleanedVille.pays;
            }
            return cleanedVille;
          });
          
          return {
            code: 200,
            data: {
              content: cleanedContent,
              totalElements: response.data.totalElements || 0,
              totalPages: response.data.totalPages || 0,
              size: response.data.size || size,
              number: response.data.number || page,
              first: response.data.first || (page === 0),
              last: response.data.last || false,
              numberOfElements: response.data.numberOfElements || cleanedContent.length,
              empty: response.data.empty || cleanedContent.length === 0
            },
            description: response.description || 'Succès'
          };
        }
        throw new Error('Format de réponse invalide');
      }),
      catchError(this.handleError.bind(this)),
      finalize(() => {
        this.loadingState.next(false);
      })
    );
  }

  searchVillesPaginated(searchTerm: string, page: number = 0, size: number = 10): Observable<PaginatedApiResponse<Ville>> {
    console.log(`🔎 Recherche villes: "${searchTerm}" - page ${page + 1}`);
    
    this.loadingState.next(true);
    
    return this.getVillesPaginated(0, 1000).pipe(
      map(response => {
        const allContent = response.data.content || [];
        
        const filteredContent = searchTerm.trim() ? 
          allContent.filter((ville: Ville) => {
            const villeLibelle = ville.libelle?.toLowerCase() || '';
            const paysLibelle = ville.pays?.libelle?.toLowerCase() || '';
            const villeStatus = ville.status?.toLowerCase() || '';
            const searchTermLower = searchTerm.toLowerCase();
            
            return villeLibelle.includes(searchTermLower) ||
                   paysLibelle.includes(searchTermLower) ||
                   villeStatus.includes(searchTermLower);
          }) : allContent;
        
        const start = page * size;
        const end = start + size;
        const paginatedContent = filteredContent.slice(start, end);
        
        const paginatedResponse: PaginatedApiResponse<Ville> = {
          code: 200,
          data: {
            content: paginatedContent,
            totalElements: filteredContent.length,
            totalPages: Math.ceil(filteredContent.length / size),
            size: size,
            number: page,
            first: page === 0,
            last: end >= filteredContent.length,
            numberOfElements: paginatedContent.length,
            empty: filteredContent.length === 0
          },
          description: 'Succès'
        };
        
        this.currentDataSubject.next(paginatedResponse);
        this.loadingState.next(false);
        
        return paginatedResponse;
      }),
      catchError(this.handleError.bind(this))
    );
  }

  getVilleByPublicId(publicId: string): Observable<ApiResponse<Ville>> {
    return this.http.get<any>(`${this.apiUrl}/get/${publicId}`, {
      headers: this.getHeaders()
    }).pipe(
      map(response => {
        if (response.code === 200 && response.data) {
          const cleanedData = { ...response.data };
          if (!cleanedData.pays || !cleanedData.pays.publicId) {
            delete cleanedData.pays;
          }
          
          return {
            code: 200,
            data: cleanedData,
            description: response.description || 'Succès'
          };
        }
        throw new Error('Ville non trouvée');
      }),
      catchError(this.handleError.bind(this))
    );
  }

  createVille(villeData: VilleRequest): Observable<ApiResponse<Ville>> {
    console.log('📝 Création ville:', villeData);
    
    if (!villeData.paysPublicId || villeData.paysPublicId.trim() === '') {
      return throwError(() => ({
        message: 'Le pays est requis',
        status: 400
      }));
    }
    
    const backendData: VilleBackendRequest = toBackendRequest(villeData);
    
    console.log('📤 Données envoyées à l\'API:', backendData);
    
    return this.http.post<any>(
      `${this.apiUrl}/save`, 
      backendData, 
      { headers: this.getHeaders() }
    ).pipe(
      map(response => {
        console.log('📥 Réponse API création:', response);
        
        if (response.code === 200 || response.code === 201) {
          const cleanedData = response.data ? { ...response.data } : {};
          if (cleanedData && (!cleanedData.pays || !cleanedData.pays.publicId)) {
            delete cleanedData.pays;
          }
          
          return {
            code: response.code,
            data: cleanedData,
            description: response.description || 'Ville créée avec succès'
          };
        }
        throw new Error(response.description || 'Erreur lors de la création');
      }),
      tap(() => {
        console.log('🔄 Actualisation de la liste des villes');
        this.refreshCurrentPage();
      }),
      catchError(this.handleError.bind(this))
    );
  }

  updateVille(publicId: string, villeData: VilleRequest): Observable<ApiResponse<Ville>> {
    console.log('📝 Mise à jour ville:', publicId, villeData);
    
    if (!villeData.paysPublicId || villeData.paysPublicId.trim() === '') {
      return throwError(() => ({
        message: 'Le pays est requis',
        status: 400
      }));
    }
    
    const backendData: VilleBackendRequest = toBackendRequest(villeData);
    
    console.log('📤 Données envoyées à l\'API pour mise à jour:', backendData);
    
    return this.http.put<any>(
      `${this.apiUrl}/update/${publicId}`, 
      backendData, 
      { headers: this.getHeaders() }
    ).pipe(
      map(response => {
        console.log('📥 Réponse API mise à jour:', response);
        
        if (response.code === 200) {
          const cleanedData = response.data ? { ...response.data } : {};
          if (cleanedData && (!cleanedData.pays || !cleanedData.pays.publicId)) {
            delete cleanedData.pays;
          }
          
          return {
            code: 200,
            data: cleanedData,
            description: response.description || 'Ville mise à jour avec succès'
          };
        }
        throw new Error(response.description || 'Erreur lors de la mise à jour');
      }),
      tap(() => {
        console.log('🔄 Actualisation de la liste des villes');
        this.refreshCurrentPage();
      }),
      catchError(this.handleError.bind(this))
    );
  }

  deleteVille(publicId: string): Observable<ApiResponse<void>> {
    console.log('🗑️ Suppression ville:', publicId);
    
    return this.http.get<any>(`${this.apiUrl}/delete/${publicId}`, {
      headers: this.getHeaders()
    }).pipe(
      map(response => {
        console.log('📥 Réponse API suppression:', response);
        
        if (response.code === 200) {
          return {
            code: 200,
            data: undefined,
            description: response.description || 'Ville supprimée avec succès'
          };
        }
        throw new Error(response.description || 'Erreur lors de la suppression');
      }),
      tap(() => {
        console.log('🔄 Actualisation de la liste des villes');
        this.refreshCurrentPage();
      }),
      catchError(this.handleError.bind(this))
    );
  }

  // ==================== MÉTHODES DE GESTION DE PAGINATION ====================

  updatePaginationState(state: Partial<PageRequest>): void {
    const currentState = this.paginationState.value;
    this.paginationState.next({
      ...currentState,
      ...state
    });
  }

  getCurrentPaginationState(): PageRequest {
    return this.paginationState.value;
  }

  refreshCurrentPage(): void {
    const currentState = this.paginationState.value;
    console.log('🔄 Rafraîchissement page:', currentState);
    
    if (currentState.searchTerm) {
      this.searchVillesPaginated(
        currentState.searchTerm, 
        currentState.page, 
        currentState.size
      ).subscribe();
    } else {
      this.getVillesPaginated(currentState.page, currentState.size).subscribe();
    }
  }

  goToPage(page: number): Observable<PaginatedApiResponse<Ville>> {
    const currentState = this.paginationState.value;
    if (currentState.searchTerm) {
      return this.searchVillesPaginated(
        currentState.searchTerm, 
        page, 
        currentState.size
      );
    } else {
      return this.getVillesPaginated(page, currentState.size);
    }
  }

  changePageSize(size: number): Observable<PaginatedApiResponse<Ville>> {
    const currentState = this.paginationState.value;
    if (currentState.searchTerm) {
      return this.searchVillesPaginated(currentState.searchTerm, 0, size);
    } else {
      return this.getVillesPaginated(0, size);
    }
  }

  resetPagination(): void {
    this.paginationState.next({
      page: 0,
      size: 10,
      sort: 'id',
      direction: 'desc'
    });
  }

  // ==================== MÉTHODES UTILITAIRES ====================

  testConnection(): Observable<any> {
    return this.http.get(`${this.apiUrl}/all`, {
      headers: this.getHeaders(),
      params: new HttpParams().set('page', '0').set('size', '1')
    }).pipe(
      tap(response => console.log('🔧 Test connexion réussi:', response)),
      catchError(this.handleError.bind(this))
    );
  }

  debugStatus(): void {
    console.group('🔍 Debug VilleService');
    console.log('API URL:', this.apiUrl);
    console.log('Pays URL:', this.paysApiUrl);
    console.log('Token présent:', !!this.tokenService.getToken());
    console.log('Pays en cache:', this.paysListSubject.value.length);
    console.log('Loading:', this.loadingState.value);
    console.groupEnd();
  }

  getCurrentData(): PaginatedApiResponse<Ville> | null {
    return this.currentDataSubject.value;
  }

  hasData(): boolean {
    const data = this.currentDataSubject.value;
    return !!(data?.data?.content && data.data.content.length > 0);
  }
}