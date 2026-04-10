import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Observable, throwError, BehaviorSubject, of } from 'rxjs';
import { catchError, map, tap, finalize } from 'rxjs/operators';
import { Router } from '@angular/router';
import { TokenService } from '../PAGES/Auth/token.service';
import { environment } from '../../../environments/environment.prod';
import { Acteur, ActeurRequest, PageRequest, PaginatedApiResponse, ApiResponse } from '../Model/acteur';

@Injectable({
  providedIn: 'root'
})
export class ActeurService {
  private apiUrl = `${environment.apiUrl}/acteur`;
  
  private authErrorSubject = new BehaviorSubject<boolean>(false);
  authError$ = this.authErrorSubject.asObservable();
  
  private paginationState = new BehaviorSubject<PageRequest>({
    page: 0,
    size: 10,
    sort: 'id',
    direction: 'desc'
  });
  
  private loadingState = new BehaviorSubject<boolean>(false);
  private currentDataSubject = new BehaviorSubject<PaginatedApiResponse<Acteur> | null>(null);
  
  paginationState$ = this.paginationState.asObservable();
  loadingState$ = this.loadingState.asObservable();
  currentData$ = this.currentDataSubject.asObservable();

  constructor(
    private http: HttpClient,
    private router: Router,
    private tokenService: TokenService
  ) {
    console.log('🎭 ActeurService initialisé');
  }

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
    console.error('❌ Erreur API ActeurService:', error);
    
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
        errorMessage = 'Acteur non trouvé';
        break;
      case 409:
        errorMessage = 'Cet acteur existe déjà';
        break;
    }
    
    return throwError(() => ({
      message: errorMessage,
      status: error.status
    }));
  }

  getActeursPaginated(page: number = 0, size: number = 10): Observable<PaginatedApiResponse<Acteur>> {
    console.log(`📄 Chargement acteurs - page ${page + 1}, taille ${size}`);
    
    this.loadingState.next(true);
    
    const params = new HttpParams()
      .set('page', page.toString())
      .set('size', size.toString());
    
    return this.http.get<any>(`${this.apiUrl}/all`, {
      headers: this.getHeaders(),
      params: params
    }).pipe(
      tap(response => {
        console.log('📄 Réponse acteurs:', response);
        
        if (response.code === 200 && response.data) {
          const paginatedResponse: PaginatedApiResponse<Acteur> = {
            code: 200,
            data: {
              content: response.data.content || [],
              totalElements: response.data.totalElements || 0,
              totalPages: response.data.totalPages || 0,
              size: response.data.size || size,
              number: response.data.number || page,
              first: response.data.first || (page === 0),
              last: response.data.last || false,
              empty: response.data.empty || false,
              numberOfElements: response.data.numberOfElements || response.data.content?.length || 0
            },
            description: response.description || 'Succès'
          };
          
          this.currentDataSubject.next(paginatedResponse);
          
          console.log('✅ Acteurs paginés:', {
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
              empty: response.data.empty || false,
              numberOfElements: response.data.numberOfElements || response.data.content?.length || 0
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

  searchActeursPaginated(searchTerm: string, page: number = 0, size: number = 10): Observable<PaginatedApiResponse<Acteur>> {
    console.log(`🔎 Recherche acteurs: "${searchTerm}" - page ${page + 1}`);
    
    this.loadingState.next(true);
    
    let params = new HttpParams()
      .set('page', page.toString())
      .set('size', size.toString());
    
    if (searchTerm.trim()) {
      params = params.set('q', searchTerm.trim());
    }
    
    return this.http.get<any>(`${this.apiUrl}/all`, {
      headers: this.getHeaders(),
      params: params
    }).pipe(
      tap(response => {
        if (response.code === 200 && response.data) {
          // Filtrer les résultats localement si l'API ne supporte pas la recherche
          const allContent = response.data.content || [];
          const filteredContent = searchTerm.trim() ? 
            allContent.filter((acteur: Acteur) => 
              acteur.libelle.toLowerCase().includes(searchTerm.toLowerCase()) ||
              acteur.status.toLowerCase().includes(searchTerm.toLowerCase())
            ) : allContent;
          
          const currentPageContent = filteredContent.slice(page * size, (page + 1) * size);
          
          const paginatedResponse: PaginatedApiResponse<Acteur> = {
            code: 200,
            data: {
              content: currentPageContent,
              totalElements: filteredContent.length,
              totalPages: Math.ceil(filteredContent.length / size),
              size: size,
              number: page,
              first: page === 0,
              last: (page + 1) * size >= filteredContent.length,
              empty: filteredContent.length === 0,
              numberOfElements: currentPageContent.length
            },
            description: response.description || 'Succès'
          };
          
          this.currentDataSubject.next(paginatedResponse);
        }
      }),
      map(response => {
        if (response.code === 200 && response.data) {
          const allContent = response.data.content || [];
          const filteredContent = searchTerm.trim() ? 
            allContent.filter((acteur: Acteur) => 
              acteur.libelle.toLowerCase().includes(searchTerm.toLowerCase()) ||
              acteur.status.toLowerCase().includes(searchTerm.toLowerCase())
            ) : allContent;
          
          const currentPageContent = filteredContent.slice(page * size, (page + 1) * size);
          
          return {
            code: 200,
            data: {
              content: currentPageContent,
              totalElements: filteredContent.length,
              totalPages: Math.ceil(filteredContent.length / size),
              size: size,
              number: page,
              first: page === 0,
              last: (page + 1) * size >= filteredContent.length,
              empty: filteredContent.length === 0,
              numberOfElements: currentPageContent.length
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

  getActeurByPublicId(publicId: string): Observable<ApiResponse<Acteur>> {
    return this.http.get<ApiResponse<Acteur>>(`${this.apiUrl}/get/${publicId}`, {
      headers: this.getHeaders()
    }).pipe(
      catchError(this.handleError)
    );
  }

  createActeur(acteurData: ActeurRequest): Observable<ApiResponse<Acteur>> {
    return this.http.post<ApiResponse<Acteur>>(
      `${this.apiUrl}/save`, 
      acteurData, 
      { headers: this.getHeaders() }
    ).pipe(
      tap(() => {
        this.refreshCurrentPage();
      }),
      catchError(this.handleError)
    );
  }

  updateActeur(publicId: string, acteurData: ActeurRequest): Observable<ApiResponse<Acteur>> {
    return this.http.put<ApiResponse<Acteur>>(
      `${this.apiUrl}/update/${publicId}`, 
      acteurData, 
      { headers: this.getHeaders() }
    ).pipe(
      tap(() => {
        this.refreshCurrentPage();
      }),
      catchError(this.handleError)
    );
  }

  deleteActeur(publicId: string): Observable<ApiResponse<void>> {
    return this.http.get<ApiResponse<void>>(`${this.apiUrl}/delete/${publicId}`, {
      headers: this.getHeaders()
    }).pipe(
      tap(() => {
        this.refreshCurrentPage();
      }),
      catchError(this.handleError)
    );
  }

  getAllActeurs(): Observable<ApiResponse<Acteur[]>> {
    return this.http.get<ApiResponse<Acteur[]>>(`${this.apiUrl}/allWithoutPagination`, {
      headers: this.getHeaders()
    }).pipe(
      catchError(this.handleError)
    );
  }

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
      this.searchActeursPaginated(
        currentState.searchTerm, 
        currentState.page, 
        currentState.size
      ).subscribe();
    } else {
      this.getActeursPaginated(currentState.page, currentState.size).subscribe();
    }
  }

  goToPage(page: number): Observable<PaginatedApiResponse<Acteur>> {
    const currentState = this.paginationState.value;
    if (currentState.searchTerm) {
      return this.searchActeursPaginated(
        currentState.searchTerm, 
        page, 
        currentState.size
      );
    } else {
      return this.getActeursPaginated(page, currentState.size);
    }
  }

  changePageSize(size: number): Observable<PaginatedApiResponse<Acteur>> {
    const currentState = this.paginationState.value;
    if (currentState.searchTerm) {
      return this.searchActeursPaginated(currentState.searchTerm, 0, size);
    } else {
      return this.getActeursPaginated(0, size);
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
    console.group('🔍 Debug ActeurService');
    console.log('API URL:', this.apiUrl);
    console.log('Token présent:', !!this.tokenService.getToken());
    console.log('Loading:', this.loadingState.value);
    console.groupEnd();
  }

  getCurrentData(): PaginatedApiResponse<Acteur> | null {
    return this.currentDataSubject.value;
  }

  hasData(): boolean {
    const data = this.currentDataSubject.value;
    return !!(data?.data?.content && data.data.content.length > 0);
  }
}