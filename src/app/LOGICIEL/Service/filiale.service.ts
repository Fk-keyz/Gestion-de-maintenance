import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Observable, throwError, BehaviorSubject, of } from 'rxjs';
import { catchError, map, tap, switchMap, finalize } from 'rxjs/operators';
import { Router } from '@angular/router';
import { Filiale, FilialeRequest, PaginatedApiResponse, ApiResponse, PageRequest } from '../Model/filial';
import { TokenService } from '../PAGES/Auth/token.service';
import { Pays } from '../Model/pays';
import { environment } from '../../../environments/environment.prod';

@Injectable({
  providedIn: 'root'
})
export class FilialeService {
  private apiUrl = `${environment.apiUrl}/filiale`;
  private paysApiUrl = `${environment.apiUrl}/pays`;
  
  private authErrorSubject = new BehaviorSubject<boolean>(false);
  private paysListSubject = new BehaviorSubject<Pays[]>([]);
  
  authError$ = this.authErrorSubject.asObservable();
  
  private paginationState = new BehaviorSubject<PageRequest>({
    page: 0,
    size: 10,
    sort: 'id',
    direction: 'desc'
  });
  
  private loadingState = new BehaviorSubject<boolean>(false);
  private currentDataSubject = new BehaviorSubject<PaginatedApiResponse<Filiale> | null>(null);
  
  // Observables publics
  paginationState$ = this.paginationState.asObservable();
  loadingState$ = this.loadingState.asObservable();
  currentData$ = this.currentDataSubject.asObservable();
  paysList$ = this.paysListSubject.asObservable();

  constructor(
    private http: HttpClient,
    private router: Router,
    private tokenService: TokenService
  ) {
    console.log('🏢 FilialeService initialisé');
  }

  // ==================== MÉTHODES PRIVÉES ====================

  private getHeaders(): HttpHeaders {
    const token = this.tokenService.getToken();
    
    let headers = new HttpHeaders({
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    });

    if (token) {
      headers = headers.set('Authorization', `Bearer ${token}`);
    }

    return headers;
  }

  private handleError(error: HttpErrorResponse): Observable<never> {
    console.error('❌ Erreur API FilialeService:', error);
    
    let errorMessage = 'Une erreur est survenue';
    
    if (error.error?.description) {
      errorMessage = error.error.description;
    } else if (error.error?.message) {
      errorMessage = error.error.message;
    } else if (error.statusText) {
      errorMessage = error.statusText;
    }
    
    switch (error.status) {
      case 0:
        errorMessage = 'Impossible de se connecter au serveur';
        break;
      case 401:
        errorMessage = 'Session expirée';
        this.authErrorSubject.next(true);
        setTimeout(() => {
          this.router.navigate(['/login']);
        }, 1000);
        break;
      case 404:
        errorMessage = 'Filiale non trouvée';
        break;
      case 409:
        errorMessage = 'Cette filiale existe déjà';
        break;
    }
    
    return throwError(() => ({
      message: errorMessage,
      status: error.status
    }));
  }

  // ==================== MÉTHODES POUR LES PAYS ====================

  /**
   * Récupérer tous les pays (version corrigée)
   */
  getAllPays(): Observable<ApiResponse<any>> {
    console.log('🌍 Récupération de tous les pays');
    
    // Utiliser une grande taille pour tout récupérer
    const params = new HttpParams()
      .set('page', '0')
      .set('size', '1000');
    
    return this.http.get<any>(`${this.paysApiUrl}/all`, {
      headers: this.getHeaders(),
      params: params
    }).pipe(
      tap(response => {
        console.log('✅ Réponse pays:', response);
        
        // Extraire les pays de la réponse
        let paysList: Pays[] = [];
        
        if (response.code === 200 && response.data) {
          if (response.data.content && Array.isArray(response.data.content)) {
            // Format paginé
            paysList = response.data.content;
          } else if (Array.isArray(response.data)) {
            // Format tableau simple
            paysList = response.data;
          }
          
          this.paysListSubject.next(paysList);
          console.log(`✅ ${paysList.length} pays chargés dans le cache`);
        }
      }),
      map(response => response),
      catchError(error => {
        console.error('❌ Erreur chargement pays:', error);
        return of({
          code: 500,
          data: [],
          description: 'Erreur lors du chargement des pays'
        });
      })
    );
  }

  /**
   * Récupérer les pays pour select (simplifié)
   */
  getCountriesForSelect(): Observable<string[]> {
    console.log('🌍 Récupération pays pour select');
    
    return this.http.get<any>(`${this.paysApiUrl}/all`, {
      headers: this.getHeaders(),
      params: new HttpParams()
        .set('page', '0')
        .set('size', '100')
    }).pipe(
      map(response => {
        if (response.code === 200 && response.data) {
          let paysList: Pays[] = [];
          
          if (response.data.content && Array.isArray(response.data.content)) {
            paysList = response.data.content;
          } else if (Array.isArray(response.data)) {
            paysList = response.data;
          }
          
          // Extraire les libellés
          const countries = paysList
            .map(p => p.libelle)
            .filter((libelle): libelle is string => 
              libelle !== undefined && libelle !== null && libelle.trim() !== ''
            )
            .sort((a, b) => a.localeCompare(b));
          
          console.log(`✅ ${countries.length} pays pour select`);
          return countries;
        }
        return [];
      }),
      catchError(error => {
        console.error('❌ Erreur getCountriesForSelect:', error);
        // Fallback
        return of(['France', 'Maroc', 'Algérie', 'Tunisie', 'Sénégal']);
      })
    );
  }

  /**
   * Charger le cache des pays
   */
  loadPaysCache(): Observable<Pays[]> {
    const cachedPays = this.paysListSubject.value;
    if (cachedPays.length > 0) {
      console.log('🌍 Retour du cache:', cachedPays.length, 'pays');
      return of(cachedPays);
    }
    
    console.log('🌍 Chargement depuis API');
    
    return this.getAllPays().pipe(
      map(response => {
        if (response.code === 200 && response.data) {
          let paysList: Pays[] = [];
          
          if (response.data.content && Array.isArray(response.data.content)) {
            paysList = response.data.content;
          } else if (Array.isArray(response.data)) {
            paysList = response.data;
          }
          
          this.paysListSubject.next(paysList);
          return paysList;
        }
        return [];
      }),
      catchError(error => {
        console.error('❌ Erreur loadPaysCache:', error);
        return of([]);
      })
    );
  }

  getCurrentPaysList(): Pays[] {
    return this.paysListSubject.value;
  }

  clearPaysCache(): void {
    this.paysListSubject.next([]);
  }

  // ==================== MÉTHODES PAGINÉES ====================

  getFilialesPaginated(page: number = 0, size: number = 10): Observable<PaginatedApiResponse<Filiale>> {
    console.log(`📄 Chargement filiales - page ${page + 1}, taille ${size}`);
    
    this.loadingState.next(true);
    
    const params = new HttpParams()
      .set('page', page.toString())
      .set('size', size.toString());
    
    return this.http.get<any>(`${this.apiUrl}/all`, {
      headers: this.getHeaders(),
      params: params
    }).pipe(
      tap(response => {
        console.log('📄 Réponse filiales:', response);
        
        if (response.code === 200 && response.data) {
          // Convertir la réponse Spring Page en format PaginatedApiResponse
          const paginatedResponse: PaginatedApiResponse<Filiale> = {
            code: 200,
            data: {
              content: response.data.content || [],
              totalElements: response.data.totalElements || 0,
              totalPages: response.data.totalPages || 0,
              size: response.data.size || size,
              number: response.data.number || page,
              first: response.data.first || (page === 0),
              last: response.data.last || false,
              numberOfElements: response.data.numberOfElements || 0,
              empty: response.data.empty || false
            },
            description: response.description || 'Succès'
          };
          
          this.currentDataSubject.next(paginatedResponse);
          
          console.log('✅ Filiales paginées:', {
            total: paginatedResponse.data.totalElements,
            page: paginatedResponse.data.number + 1,
            pages: paginatedResponse.data.totalPages,
            content: paginatedResponse.data.content.length
          });
        }
      }),
      map(response => {
        if (response.code === 200 && response.data) {
          return {
            code: 200,
            data: {
              content: response.data.content || [],
              totalElements: response.data.totalElements || 0,
              totalPages: response.data.totalPages || 0,
              size: response.data.size || size,
              number: response.data.number || page,
              first: response.data.first || (page === 0),
              last: response.data.last || false,
              numberOfElements: response.data.numberOfElements || 0,
              empty: response.data.empty || false
            },
            description: response.description || 'Succès'
          };
        }
        throw new Error('Format de réponse invalide');
      }),
      catchError(this.handleError),
      finalize(() => {
        this.loadingState.next(false);
      })
    );
  }

  searchFilialesPaginated(searchTerm: string, page: number = 0, size: number = 10): Observable<PaginatedApiResponse<Filiale>> {
    console.log(`🔎 Recherche filiales: "${searchTerm}" - page ${page + 1}`);
    
    this.loadingState.next(true);
    
    let params = new HttpParams()
      .set('page', page.toString())
      .set('size', size.toString());
    
    if (searchTerm.trim()) {
      params = params.set('q', searchTerm.trim());
    }
    
    return this.http.get<any>(`${this.apiUrl}/search`, {
      headers: this.getHeaders(),
      params: params
    }).pipe(
      tap(response => {
        if (response.code === 200 && response.data) {
          const paginatedResponse: PaginatedApiResponse<Filiale> = {
            code: 200,
            data: {
              content: response.data.content || [],
              totalElements: response.data.totalElements || 0,
              totalPages: response.data.totalPages || 0,
              size: response.data.size || size,
              number: response.data.number || page,
              first: response.data.first || (page === 0),
              last: response.data.last || false,
              numberOfElements: response.data.numberOfElements || 0,
              empty: response.data.empty || false
            },
            description: response.description || 'Succès'
          };
          
          this.currentDataSubject.next(paginatedResponse);
        }
      }),
      map(response => {
        if (response.code === 200 && response.data) {
          return {
            code: 200,
            data: {
              content: response.data.content || [],
              totalElements: response.data.totalElements || 0,
              totalPages: response.data.totalPages || 0,
              size: response.data.size || size,
              number: response.data.number || page,
              first: response.data.first || (page === 0),
              last: response.data.last || false,
              numberOfElements: response.data.numberOfElements || 0,
              empty: response.data.empty || false,
              pageable: response.data.pageable || {}
            },
            description: response.description || 'Succès'
          };
        }
        throw new Error('Format de réponse invalide');
      }),
      catchError(this.handleError),
      finalize(() => {
        this.loadingState.next(false);
      })
    );
  }

  // ==================== MÉTHODES CRUD ====================

  getFilialeByPublicId(publicId: string): Observable<ApiResponse<Filiale>> {
    return this.http.get<ApiResponse<Filiale>>(`${this.apiUrl}/get/${publicId}`, {
      headers: this.getHeaders()
    }).pipe(
      catchError(this.handleError)
    );
  }

  createFiliale(filialeData: FilialeRequest): Observable<ApiResponse<Filiale>> {
    return this.http.post<ApiResponse<Filiale>>(
      `${this.apiUrl}/save`, 
      filialeData, 
      { headers: this.getHeaders() }
    ).pipe(
      tap(() => {
        this.refreshCurrentPage();
      }),
      catchError(this.handleError)
    );
  }

  updateFiliale(publicId: string, filialeData: FilialeRequest): Observable<ApiResponse<Filiale>> {
    return this.http.put<ApiResponse<Filiale>>(
      `${this.apiUrl}/update/${publicId}`, 
      filialeData, 
      { headers: this.getHeaders() }
    ).pipe(
      tap(() => {
        this.refreshCurrentPage();
      }),
      catchError(this.handleError)
    );
  }

  deleteFiliale(publicId: string): Observable<ApiResponse<void>> {
    return this.http.get<ApiResponse<void>>(`${this.apiUrl}/delete/${publicId}`, {
      headers: this.getHeaders()
    }).pipe(
      tap(() => {
        this.refreshCurrentPage();
      }),
      catchError(this.handleError)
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
    if (currentState.searchTerm) {
      this.searchFilialesPaginated(
        currentState.searchTerm, 
        currentState.page, 
        currentState.size
      ).subscribe();
    } else {
      this.getFilialesPaginated(currentState.page, currentState.size).subscribe();
    }
  }

  goToPage(page: number): Observable<PaginatedApiResponse<Filiale>> {
    const currentState = this.paginationState.value;
    if (currentState.searchTerm) {
      return this.searchFilialesPaginated(
        currentState.searchTerm, 
        page, 
        currentState.size
      );
    } else {
      return this.getFilialesPaginated(page, currentState.size);
    }
  }

  changePageSize(size: number): Observable<PaginatedApiResponse<Filiale>> {
    const currentState = this.paginationState.value;
    if (currentState.searchTerm) {
      return this.searchFilialesPaginated(currentState.searchTerm, 0, size);
    } else {
      return this.getFilialesPaginated(0, size);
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
      catchError(error => {
        console.error('🔧 Test connexion échoué:', error);
        return this.handleError(error);
      })
    );
  }

  debugStatus(): void {
    console.group('🔍 Debug FilialeService');
    console.log('API URL:', this.apiUrl);
    console.log('Pays URL:', this.paysApiUrl);
    console.log('Token présent:', !!this.tokenService.getToken());
    console.log('Pays en cache:', this.paysListSubject.value.length);
    console.log('Loading:', this.loadingState.value);
    console.groupEnd();
  }

  getCurrentData(): PaginatedApiResponse<Filiale> | null {
    return this.currentDataSubject.value;
  }

  hasData(): boolean {
    const data = this.currentDataSubject.value;
    return !!(data?.data?.content && data.data.content.length > 0);
  }


  /**
 * Récupérer toutes les filiales (sans pagination) - Pour compatibilité
 */
getAllFiliales(): Observable<any> {
  console.log('📋 getAllFiliales (compatibilité)');
  
  return this.http.get<any>(`${this.apiUrl}/all`, {
    headers: this.getHeaders(),
    params: new HttpParams()
      .set('page', '0')
      .set('size', '1000')
  }).pipe(
    map(response => {
      if (response.code === 200 && response.data) {
        // Retourner directement la réponse pour compatibilité
        return response;
      }
      return {
        code: 500,
        data: [],
        description: 'Erreur'
      };
    }),
    catchError(error => {
      console.error('❌ Erreur getAllFiliales:', error);
      return of({
        code: 500,
        data: [],
        description: error.message
      });
    })
  );
}



}