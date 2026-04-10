import { HttpClient, HttpHeaders, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { BehaviorSubject, Observable, of, tap, map, catchError, switchMap, throwError, finalize } from 'rxjs';
import { environment } from '../../../environments/environment.prod';
import { TokenService } from '../PAGES/Auth/token.service';
import { PaginatedApiResponse, PageRequest, ApiResponse } from './prestation.service';
import { Urgence, UrgenceFiltreParams, UrgenceRequestUnion } from '../Model/urgence';
import { Acteur } from '../Model/acteur';
import { Statuts } from '../Model/statuts';


export interface Page<T> {
  content: T[];
  pageable: {
    pageNumber: number;
    pageSize: number;
    sort: {
      sorted: boolean;
      empty: boolean;
      unsorted: boolean;
    };
    offset: number;
    paged: boolean;
    unpaged: boolean;
  };
  totalElements: number;
  totalPages: number;
  last: boolean;
  size: number;
  number: number;
  sort: {
    sorted: boolean;
    empty: boolean;
    unsorted: boolean;
  };
  numberOfElements: number;
  first: boolean;
  empty: boolean;
}


@Injectable({
  providedIn: 'root'
})
export class ADurgenceService {
    private baseUrl = `${environment.apiUrl}/urgence`;
  
  private authErrorSubject = new BehaviorSubject<boolean>(false);
  private loadingState = new BehaviorSubject<boolean>(false);
  private currentDataSubject = new BehaviorSubject<PaginatedApiResponse<Urgence> | null>(null);
  
  private paginationState = new BehaviorSubject<PageRequest>({
    page: 0,
    size: 10,
    sort: 'createdAt',
    direction: 'desc'
  });

  // Stocker les listes pour la conversion ID -> Libellé
  private acteursList: Acteur[] = [];
  private statutsList: Statuts[] = [];
  
  authError$ = this.authErrorSubject.asObservable();
  loadingState$ = this.loadingState.asObservable();
  currentData$ = this.currentDataSubject.asObservable();
  paginationState$ = this.paginationState.asObservable();

  constructor(
    private http: HttpClient,
    private router: Router,
    private tokenService: TokenService
  ) {
    console.log('🚨 UrgenceService initialisé');
  }

  // ==================== MÉTHODES D'AUTHENTIFICATION ====================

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

  private handleAuthError(message: string): void {
    console.error('🔴 Erreur d\'authentification:', message);
    this.authErrorSubject.next(true);
    
    setTimeout(() => {
      this.router.navigate(['/login'], {
        queryParams: { expired: 'true' }
      });
    }, 500);
  }

  private handleError(error: HttpErrorResponse): Observable<never> {
    console.error('❌ Erreur API Urgence:', error);
    
    let errorMessage = 'Une erreur est survenue lors de l\'opération';
    
    if (error.error instanceof ErrorEvent) {
      errorMessage = `Erreur client: ${error.error.message}`;
    } else {
      const backendError = error.error;
      
      if (backendError?.description) {
        errorMessage = backendError.description;
      } else if (backendError?.message) {
        errorMessage = backendError.message;
      }
      
      switch (error.status) {
        case 0:
          errorMessage = 'Impossible de se connecter au serveur';
          break;
        case 400:
          errorMessage = errorMessage || 'Données invalides fournies';
          break;
        case 401:
          errorMessage = 'Session expirée. Veuillez vous reconnecter';
          this.handleAuthError('Non authentifié');
          break;
        case 403:
          errorMessage = 'Accès refusé. Vous n\'avez pas les permissions nécessaires';
          break;
        case 404:
          errorMessage = 'Urgence non trouvée';
          break;
        case 500:
          errorMessage = 'Erreur interne du serveur';
          break;
      }
    }
    
    return throwError(() => ({
      message: errorMessage,
      originalError: error,
      status: error.status
    }));
  }

  // ==================== MÉTHODES POUR GÉRER LES LISTES ====================

  setActeursList(acteurs: Acteur[]): void {
    this.acteursList = acteurs;
    console.log('📋 Acteurs stockés dans le service:', this.acteursList.length);
  }

  setStatutsList(statuts: Statuts[]): void {
    this.statutsList = statuts;
    console.log('📋 Statuts stockés dans le service:', this.statutsList.length);
  }

  private getActeurById(acteurId: string): Acteur | undefined {
    return this.acteursList.find(a => a.publicId === acteurId);
  }

  private getStatutById(statutId: string): Statuts | undefined {
    return this.statutsList.find(s => s.publicId === statutId);
  }

  // ==================== MÉTHODES CRUD ====================

  createUrgence(urgence: UrgenceRequestUnion): Observable<ApiResponse<Urgence>> {
    console.log('➕ Création d\'une nouvelle urgence');
    
    return this.http.post<ApiResponse<Urgence>>(
      `${this.baseUrl}/save`, 
      urgence, 
      {
        headers: this.getHeaders(),
        observe: 'response'
      }
    ).pipe(
      tap(response => {
        console.log('✅ Urgence créée avec succès');
        this.refreshCurrentPage();
      }),
      map(response => response.body as ApiResponse<Urgence>),
      catchError(this.handleError)
    );
  }

  updateUrgence(publicId: string, urgence: UrgenceRequestUnion): Observable<ApiResponse<Urgence>> {
    console.log(`✏️ Mise à jour de l'urgence ${publicId}`);
    
    return this.http.put<ApiResponse<Urgence>>(
      `${this.baseUrl}/update/${publicId}`, 
      urgence, 
      {
        headers: this.getHeaders(),
        observe: 'response'
      }
    ).pipe(
      tap(response => {
        console.log('✅ Urgence mise à jour avec succès');
        this.refreshCurrentPage();
      }),
      map(response => response.body as ApiResponse<Urgence>),
      catchError(this.handleError)
    );
  }

  getUrgence(publicId: string): Observable<ApiResponse<Urgence>> {
    console.log(`🔍 Récupération de l'urgence ${publicId}`);
    
    return this.http.get<ApiResponse<Urgence>>(
      `${this.baseUrl}/get/${publicId}`, 
      {
        headers: this.getHeaders(),
        observe: 'response'
      }
    ).pipe(
      tap(response => {
        console.log('✅ Urgence récupérée avec succès');
      }),
      map(response => response.body as ApiResponse<Urgence>),
      catchError(this.handleError)
    );
  }

  deleteUrgence(publicId: string): Observable<ApiResponse<void>> {
    console.log(`🗑️ Suppression de l'urgence ${publicId}`);
    
    return this.http.get<ApiResponse<void>>(
      `${this.baseUrl}/delete/${publicId}`, 
      {
        headers: this.getHeaders(),
        observe: 'response'
      }
    ).pipe(
      tap(() => {
        console.log('✅ Urgence supprimée avec succès');
        this.refreshCurrentPage();
      }),
      map(response => response.body as ApiResponse<void>),
      catchError(this.handleError)
    );
  }

 // Modifiez la méthode cloturerUrgence dans le service
cloturerUrgence(publicId: string, recommandation: string): Observable<ApiResponse<Urgence>> {
  console.log(`🔒 Clôture de l'urgence ${publicId} avec recommandation:`, recommandation);
  
  const body = {
    recommandationDirection: recommandation
  };

  return this.http.put<ApiResponse<Urgence>>(
    `${this.baseUrl}/cloturer/${publicId}`, 
    body, // Envoyez le body au lieu des params
    {
      headers: this.getHeaders(),
      observe: 'response'
    }
  ).pipe(
    tap(response => {
      console.log('✅ Urgence clôturée avec succès', response.body);
      this.refreshCurrentPage();
    }),
    map(response => response.body as ApiResponse<Urgence>),
    catchError(this.handleError)
  );
}

  // ==================== MÉTHODES PAGINÉES ====================

  getAllUrgencesPaginated(pagination: PageRequest): Observable<PaginatedApiResponse<Urgence>> {
    console.log(`📄 Chargement page ${pagination.page + 1} des urgences`);
    
    this.loadingState.next(true);
    
    let params = new HttpParams()
      .set('page', pagination.page.toString())
      .set('size', pagination.size.toString());

    if (pagination.sort) {
      params = params.set('sort', pagination.sort);
    }
    if (pagination.direction) {
      params = params.set('direction', pagination.direction);
    }
    if (pagination.searchTerm) {
      params = params.set('description', pagination.searchTerm);
    }

    return this.http.get<PaginatedApiResponse<Urgence>>(`${this.baseUrl}/all`, {
      headers: this.getHeaders(),
      params: params,
      observe: 'response'
    }).pipe(
      tap(response => {
        if (response.body?.data) {
          console.log('✅ Urgences paginées récupérées:', {
            total: response.body.data.totalElements,
            page: response.body.data.number + 1,
            pages: response.body.data.totalPages,
            count: response.body.data.content?.length || 0
          });
          
          this.currentDataSubject.next(response.body);
          
          this.paginationState.next({
            ...this.paginationState.value,
            page: pagination.page,
            size: pagination.size,
            sort: pagination.sort,
            direction: pagination.direction,
            searchTerm: pagination.searchTerm
          });
        }
      }),
      map(response => response.body as PaginatedApiResponse<Urgence>),
      catchError(this.handleError),
      finalize(() => this.loadingState.next(false))
    );
  }

  // ==================== MÉTHODES DE LISTE (NON PAGINÉES) ====================

  getAllUrgences(): Observable<ApiResponse<Urgence[]>> {
    console.log('📋 Récupération de toutes les urgences');
    
    return this.http.get<ApiResponse<Urgence[]>>(
      `${this.baseUrl}/all`, 
      {
        headers: this.getHeaders(),
        observe: 'response'
      }
    ).pipe(
      tap(response => {
        console.log(`✅ ${response.body?.data?.length || 0} urgences récupérées`);
      }),
      map(response => response.body as ApiResponse<Urgence[]>),
      catchError(this.handleError)
    );
  }

  // ==================== MÉTHODES DE FILTRAGE ====================

  filterUrgences(params: UrgenceFiltreParams): Observable<ApiResponse<Urgence[]>> {
    console.log('🔍 Filtrage des urgences avec params:', params);
    
    let httpParams = new HttpParams();

    // Ajouter les paramètres de pagination (obligatoires pour le backend)
    httpParams = httpParams.set('page', '0');
    httpParams = httpParams.set('size', '1000'); // Un grand nombre pour tout récupérer

    // Ajouter tous les paramètres de filtrage
    if (params.filiale) {
      httpParams = httpParams.set('filiale', params.filiale);
    }
    
    if (params.description) {
      httpParams = httpParams.set('description', params.description);
    }
    
    if (params.dateButoireDebut) {
      httpParams = httpParams.set('dateButoireDebut', params.dateButoireDebut);
    }
    
    if (params.dateButoireFin) {
      httpParams = httpParams.set('dateButoireFin', params.dateButoireFin);
    }
    
    if (params.dateSaisieDebut) {
      httpParams = httpParams.set('dateSaisieDebut', params.dateSaisieDebut);
    }
    
    if (params.dateSaisieFin) {
      httpParams = httpParams.set('dateSaisieFin', params.dateSaisieFin);
    }
    
    if (params.acteurLibelle) {
      httpParams = httpParams.set('acteurLibelle', params.acteurLibelle);
    }
    
    if (params.priorite) {
      httpParams = httpParams.set('priorite', params.priorite);
    }
    
    if (params.obervationFiliale) {
      httpParams = httpParams.set('obervationFiliale', params.obervationFiliale);
    }
    
    if (params.statutsLibelle) {
      httpParams = httpParams.set('statutsLibelle', params.statutsLibelle);
    }
    
    if (params.etat) {
      httpParams = httpParams.set('etat', params.etat);
    }

    console.log('🔗 Paramètres envoyés au backend:', httpParams.toString());

    return this.http.get<ApiResponse<Page<Urgence>>>(
      `${this.baseUrl}/AllUrgenceFiltre`, 
      {
        headers: this.getHeaders(),
        params: httpParams,
        observe: 'response'
      }
    ).pipe(
      tap(response => {
        console.log('✅ Réponse brute du filtrage:', response);
        if (response.body?.data) {
          const page = response.body.data;
          console.log(`✅ ${page.totalElements} urgences trouvées, ${page.content?.length || 0} retournées`);
        }
      }),
      map(response => {
        // Convertir Page<Urgence> en Urgence[]
        if (response.body?.data) {
          const page = response.body.data;
          return {
            code: response.body.code,
            description: response.body.description,
            data: page.content || [] // Extraire le contenu de la page
          } as ApiResponse<Urgence[]>;
        }
        return { code: 200, description: 'Succès', data: [] } as ApiResponse<Urgence[]>;
      }),
      catchError((error: HttpErrorResponse) => {
        console.error('❌ Erreur filtrage détaillée:', {
          status: error.status,
          statusText: error.statusText,
          url: error.url,
          error: error.error
        });
        return this.handleError(error);
      })
    );
  }

  // ==================== MÉTHODES DE GESTION DE PAGINATION ====================

  refreshCurrentPage(): void {
    const currentState = this.paginationState.value;
    console.log('🔄 Rafraîchissement de la page courante');
    
    this.getAllUrgencesPaginated(currentState).subscribe({
      error: (error) => {
        console.error('❌ Erreur lors du rafraîchissement:', error);
      }
    });
  }

  // ==================== MÉTHODES UTILITAIRES ====================

  formatDate(date: Date | string): string {
    if (!date) return '';
    const d = new Date(date);
    return d.toISOString().split('T')[0];
  }

  isCloturee(urgence: Urgence): boolean {
    return urgence.etat === 'CLOTURE';
  }

  isUrgent(urgence: Urgence): boolean {
    return urgence.priorite === 'URGENT';
  }

  getEtatBadgeClass(urgence: Urgence): string {
    switch (urgence.etat) {
      case 'OUVERT': return 'badge bg-warning';
      case 'CLOTURE': return 'badge bg-success';
      default: return 'badge bg-secondary';
    }
  }

  getPrioriteBadgeClass(urgence: Urgence): string {
    switch (urgence.priorite) {
      case 'URGENT': return 'badge bg-danger';
      case 'NON_URGENT': return 'badge bg-info';
      default: return 'badge bg-secondary';
    }
  }

  clearData(): void {
    this.currentDataSubject.next(null);
    this.paginationState.next({
      page: 0,
      size: 10,
      sort: 'createdAt',
      direction: 'desc'
    });
  }
}