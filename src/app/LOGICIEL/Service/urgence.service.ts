
import { UrgenceRequestMultiActeur } from './../Model/urgence';
import { HttpClient, HttpHeaders, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { BehaviorSubject, Observable, of, tap, map, catchError, switchMap, throwError, finalize } from 'rxjs';
import { environment } from '../../../environments/environment.prod';
import { Urgence, UrgenceRequest, UrgenceFiltreParams, UrgenceRequestSimple, UrgenceRequestUnion } from '../Model/urgence';
import { TokenService } from '../PAGES/Auth/token.service';
import { PaginatedApiResponse, PageRequest, ApiResponse } from './prestation.service';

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
export class UrgenceService {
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
          errorMessage = 'Impossible de se connecter au serveur. Vérifiez que le backend est démarré.';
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
          errorMessage = 'Erreur interne du serveur: ' + (backendError?.message || '');
          break;
      }
    }

    return throwError(() => ({
      message: errorMessage,
      originalError: error,
      status: error.status
    }));
  }

  // ==================== MÉTHODE CLÔTURE CORRIGÉE ====================

  // urgence.service.ts - Méthode corrigée pour la clôture
  // Méthode de clôture avec fallbacks multiples
  // urgence.service.ts - Méthode complètement corrigée

  private cloturerViaUpdate(publicId: string, recommandation: string): Observable<ApiResponse<Urgence>> {
    console.log(`🔒 Clôture via UPDATE pour ${publicId}`);

    return this.getUrgence(publicId).pipe(
      switchMap((urgenceResponse: ApiResponse<Urgence>) => {
        if (urgenceResponse.code !== 200 || !urgenceResponse.data) {
          throw new Error('Impossible de récupérer l\'urgence pour clôture');
        }

        const urgence = urgenceResponse.data;

        // Créer l'objet EXACTEMENT comme le backend l'attend
        // Regardez dans votre backend Java comment Urgence est structurée
        const updateData = {
          // Champs de base
          description: urgence.description || '',
          filiale: urgence.filiale || '',
          dateButoire: this.formatDateForAPI(urgence.dateButoire),
          dateSaisie: this.formatDateForAPI(urgence.dateSaisie),

          // Objets nested comme attendus par le backend
          acteur: {
            publicId: urgence.acteur?.publicId || '',
            libelle: urgence.acteur?.libelle || ''
          },

          statuts: {
            publicId: urgence.statuts?.publicId || '',
            libelle: urgence.statuts?.libelle || ''
          },

          priorite: urgence.priorite || 'NON_URGENT',
          obervationFiliale: urgence.obervationFiliale || '',

          // Champs de clôture
          recommandationDirection: recommandation,
          etat: 'CLOTURE',

          // Autres champs potentiels
          dateCloture: new Date().toISOString()
        };

        console.log('📦 Données envoyées pour UPDATE:', JSON.stringify(updateData, null, 2));

        // Utiliser l'endpoint update
        return this.http.put<ApiResponse<Urgence>>(
          `${this.baseUrl}/update/${publicId}`,
          updateData,
          {
            headers: this.getHeaders(),
            observe: 'response'
          }
        ).pipe(
          tap(response => {
            console.log('✅ Réponse UPDATE:', response.body);
            this.refreshCurrentPage();
          }),
          map(response => response.body as ApiResponse<Urgence>),
          catchError((error: HttpErrorResponse) => {
            console.error('❌ Erreur UPDATE:', error);
            return throwError(() => error);
          })
        );
      }),
      catchError(this.handleError)
    );
  }

  // Méthode principale améliorée
  cloturerUrgence(publicId: string, recommandation: string): Observable<ApiResponse<Urgence>> {
    console.log(`🔒 Clôture de l'urgence ${publicId}`);

    const clotureDto = {
      recommandationDirection: recommandation
    };

    return this.http.put<ApiResponse<Urgence>>(
      `${this.baseUrl}/cloturer/${publicId}`,
      clotureDto,
      {
        headers: this.getHeaders(),
        observe: 'response'
      }
    ).pipe(
      tap(response => {
        console.log('✅ Urgence clôturée avec succès:', response.body);
        this.refreshCurrentPage();
      }),
      map(response => response.body as ApiResponse<Urgence>),
      catchError(this.handleError)
    );
  }
  // Méthode pour essayer la clôture directe
  private tryDirectCloture(publicId: string, recommandation: string): Observable<ApiResponse<Urgence>> {
    return new Observable<ApiResponse<Urgence>>(observer => {
      const token = this.tokenService.getToken();
      const clotureDto = { recommandationDirection: recommandation };

      // Essayer POST d'abord (plus logique)
      fetch(`${this.baseUrl}/cloturer/${publicId}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(clotureDto)
      })
        .then(async response => {
          if (response.ok) {
            const data = await response.json();
            console.log('✅ Clôture directe réussie (POST):', data);

            const apiResponse: ApiResponse<Urgence> = {
              code: data.code || 200,
              description: data.description || 'Urgence clôturée avec succès',
              data: data.data || null
            };

            this.refreshCurrentPage();
            observer.next(apiResponse);
            observer.complete();
          } else if (response.status === 405) {
            // Si POST non supporté, essayer PUT
            console.log('🔄 POST non supporté, essai avec PUT...');
            return this.tryPutCloture(publicId, recommandation, observer);
          } else {
            throw new Error(`HTTP ${response.status}: ${response.statusText}`);
          }
        })
        .catch(error => {
          console.error('❌ Erreur clôture directe:', error);
          observer.error(error);
        });
    });
  }



  // Dans UrgenceService
  private formatDateForAPI(date: Date | string | undefined): string {
    if (!date) return '';

    try {
      const dateObj = typeof date === 'string' ? new Date(date) : date;

      if (isNaN(dateObj.getTime())) {
        console.warn('⚠️ Date invalide:', date);
        return '';
      }

      // Format YYYY-MM-DD pour le backend
      const year = dateObj.getFullYear();
      const month = String(dateObj.getMonth() + 1).padStart(2, '0');
      const day = String(dateObj.getDate()).padStart(2, '0');

      return `${year}-${month}-${day}`;
    } catch (error) {
      console.error('❌ Erreur formatage date:', error);
      return '';
    }
  }


  // Méthode pour essayer PUT
  private tryPutCloture(publicId: string, recommandation: string, observer: any): void {
    const token = this.tokenService.getToken();
    const clotureDto = { recommandationDirection: recommandation };

    fetch(`${this.baseUrl}/cloturer/${publicId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify(clotureDto)
    })
      .then(async response => {
        if (response.ok) {
          const data = await response.json();
          console.log('✅ Clôture réussie (PUT):', data);

          const apiResponse: ApiResponse<Urgence> = {
            code: data.code || 200,
            description: data.description || 'Urgence clôturée avec succès',
            data: data.data || null
          };

          this.refreshCurrentPage();
          observer.next(apiResponse);
          observer.complete();
        } else {
          throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }
      })
      .catch(error => {
        console.error('❌ Erreur PUT:', error);
        observer.error(error);
      });
  }

  // Méthode utilitaire pour formater les dates

  // Alternative: Utiliser updateUrgence pour la clôture
  cloturerUrgenceViaUpdate(publicId: string, recommandation: string): Observable<ApiResponse<Urgence>> {
    console.log(`🔒 Clôture via update pour ${publicId}`);

    return this.getUrgence(publicId).pipe(
      switchMap((urgenceResponse: ApiResponse<Urgence>) => {
        if (urgenceResponse.code !== 200 || !urgenceResponse.data) {
          throw new Error('Impossible de récupérer l\'urgence pour clôture');
        }

        const urgence = urgenceResponse.data;

        // Créer un objet Urgence pour l'update (tel qu'attendu par le backend)
        const updateUrgence = {
          description: urgence.description || '',
          filiale: urgence.filiale || '',
          dateButoire: this.formatDateForAPI(urgence.dateButoire),
          dateSaisie: this.formatDateForAPI(urgence.dateSaisie),
          acteur: { publicId: urgence.acteur?.publicId || '' },
          priorite: urgence.priorite || 'NON_URGENT',
          obervationFiliale: urgence.obervationFiliale || '',
          statuts: { publicId: urgence.statuts?.publicId || '' },
          recommandationDirection: recommandation,
          etat: 'CLOTURE'
        };

        console.log('📦 Données pour update:', updateUrgence);
        return this.updateUrgenceWithMultipleActeurs(publicId, updateUrgence, []);
      }),
      catchError(this.handleError)
    );
  }

  // ==================== MÉTHODES CRUD ====================


// Dans urgence.service.ts - Méthode corrigée pour créer avec plusieurs acteurs

createUrgenceWithMultipleActeurs(urgenceData: any, acteurIds: string[]): Observable<ApiResponse<Urgence[]>> {
  console.log('➕ Création d\'une nouvelle urgence avec plusieurs acteurs', { urgenceData, acteurIds });
  
  // Construire les paramètres de requête
  let params = new HttpParams();
  acteurIds.forEach(id => {
    params = params.append('acteurIds', id);
  });

  // Le body ne doit contenir que les données de l'urgence (sans les acteurs)
  const body = {
    filiale: urgenceData.filiale,
    description: urgenceData.description,
    dateButoire: urgenceData.dateButoire,
    dateSaisie: urgenceData.dateSaisie,
    priorite: urgenceData.priorite,
    obervationFiliale: urgenceData.obervationFiliale,
    statuts: urgenceData.statuts,
    etat: urgenceData.etat
  };

  console.log('📤 Body:', body);
  console.log('🔗 Params:', params.toString());

  return this.http.post<ApiResponse<Urgence[]>>(
    `${this.baseUrl}/saveWithMoreActeur`, 
    body,
    {
      headers: this.getHeaders(),
      params: params,
      observe: 'response'
    }
  ).pipe(
    tap(response => {
      console.log('✅ Urgences créées avec succès:', response.body);
      this.refreshCurrentPage();
    }),
    map(response => response.body as ApiResponse<Urgence[]>),
    catchError(this.handleError)
  );
}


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

// Si vous avez besoin de gérer l'édition avec plusieurs acteurs

updateUrgenceWithMultipleActeurs(publicId: string, urgenceData: any, acteurIds: string[]): Observable<ApiResponse<Urgence>> {
  console.log(`✏️ Mise à jour de l'urgence ${publicId} avec plusieurs acteurs`);
  
  let params = new HttpParams();
  acteurIds.forEach(id => {
    params = params.append('acteurIds', id);
  });

  const body = {
    description: urgenceData.description,
    filiale: urgenceData.filiale,
    dateButoire: urgenceData.dateButoire,
    dateSaisie: urgenceData.dateSaisie,
    priorite: urgenceData.priorite,
    obervationFiliale: urgenceData.obervationFiliale,
    statuts: urgenceData.statuts,
    etat: urgenceData.etat
  };

  return this.http.put<ApiResponse<Urgence>>(
    `${this.baseUrl}/update/${publicId}`, 
    body,
    {
      headers: this.getHeaders(),
      params: params,
      observe: 'response'
    }
  ).pipe(
    tap(response => {
      console.log('✅ Urgence mise à jour avec succès:', response.body);
      this.refreshCurrentPage();
    }),
    map(response => response.body as ApiResponse<Urgence>),
    catchError(this.handleError)
  );
}

// Dans urgence.service.ts
updateUrgence(publicId: string, urgenceData: any): Observable<ApiResponse<Urgence>> {
  console.log(`✏️ Mise à jour de l'urgence ${publicId}`);

  // Nettoyer les données pour la modification (un seul acteur)
  const cleanData = {
    description: urgenceData.description,
    filiale: urgenceData.filiale,
    dateButoire: this.formatDateForAPI(urgenceData.dateButoire),
    dateSaisie: this.formatDateForAPI(urgenceData.dateSaisie),
    priorite: urgenceData.priorite,
    obervationFiliale: urgenceData.obervationFiliale || '',
    statuts: {
      publicId: urgenceData.statuts?.publicId || ''
    },
    acteur: {
      publicId: urgenceData.acteur?.publicId || ''
    },
    etat: urgenceData.etat || 'OUVERT'
  };

  console.log('📤 Données envoyées pour mise à jour:', cleanData);

  return this.http.put<ApiResponse<Urgence>>(
    `${this.baseUrl}/update/${publicId}`,
    cleanData,
    {
      headers: this.getHeaders(),
      observe: 'response'
    }
  ).pipe(
    tap(response => {
      console.log('✅ Urgence mise à jour avec succès:', response.body);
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

  // ==================== MÉTHODES PAGINÉES ====================

  getAllUrgencesPaginated(pagination: PageRequest): Observable<PaginatedApiResponse<Urgence>> {
    console.log(`📄 Chargement page ${pagination.page + 1} des urgences`);

    this.loadingState.next(true);

    let params = new HttpParams()
      .set('page', pagination.page.toString())
      .set('size', pagination.size.toString());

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
            size: pagination.size
          });
        }
      }),
      map(response => response.body as PaginatedApiResponse<Urgence>),
      catchError(this.handleError),
      finalize(() => this.loadingState.next(false))
    );
  }

  // ==================== MÉTHODES DE FILTRAGE CORRIGÉES ====================

  filterUrgences(params: UrgenceFiltreParams): Observable<ApiResponse<Page<Urgence>>> {
    console.log('🔍 Filtrage des urgences avec params:', params);

    let httpParams = new HttpParams()
      .set('page', params.page?.toString() || '0')
      .set('size', params.size?.toString() || '100');

    // Mapper les paramètres exactement comme le backend les attend
    if (params.filiale) {
      httpParams = httpParams.set('filiale', params.filiale);
    }
    if (params.description) {
      httpParams = httpParams.set('description', params.description);
    }
    if (params.dateButoireDebut) {
      httpParams = httpParams.set('dateButoireDebut', this.formatDateForAPI(params.dateButoireDebut));
    }
    if (params.dateButoireFin) {
      httpParams = httpParams.set('dateButoireFin', this.formatDateForAPI(params.dateButoireFin));
    }
    if (params.dateSaisieDebut) {
      httpParams = httpParams.set('dateSaisieDebut', this.formatDateForAPI(params.dateSaisieDebut));
    }
    if (params.dateSaisieFin) {
      httpParams = httpParams.set('dateSaisieFin', this.formatDateForAPI(params.dateSaisieFin));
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
    if (params.recommandationDirection) {
      httpParams = httpParams.set('recommandationDirection', params.recommandationDirection);
    }

    console.log('🔗 URL avec paramètres:', `${this.baseUrl}/AllUrgenceFiltre?${httpParams.toString()}`);

    return this.http.get<ApiResponse<Page<Urgence>>>(
      `${this.baseUrl}/AllUrgenceFiltre`,
      {
        headers: this.getHeaders(),
        params: httpParams,
        observe: 'response'
      }
    ).pipe(
      tap(response => {
        console.log('✅ Réponse brute du filtrage:', response.body);
      }),
      map(response => response.body as ApiResponse<Page<Urgence>>),
      catchError(this.handleError)
    );
  }

  // ==================== MÉTHODES UTILITAIRES ====================
  /*
    private formatDateForAPI(date: Date | string | undefined): string {
      if (!date) return '';
      
      try {
        const dateObj = typeof date === 'string' ? new Date(date) : date;
        
        if (isNaN(dateObj.getTime())) {
          console.warn('⚠️ Date invalide:', date);
          return '';
        }
        
        // Format YYYY-MM-DD attendu par le backend
        const year = dateObj.getFullYear();
        const month = String(dateObj.getMonth() + 1).padStart(2, '0');
        const day = String(dateObj.getDate()).padStart(2, '0');
        
        return `${year}-${month}-${day}`;
      } catch (error) {
        console.error('❌ Erreur formatage date:', error);
        return '';
      }
    }
      */

  refreshCurrentPage(): void {
    const currentState = this.paginationState.value;
    console.log('🔄 Rafraîchissement de la page courante');

    this.getAllUrgencesPaginated(currentState).subscribe({
      error: (error) => {
        console.error('❌ Erreur lors du rafraîchissement:', error);
      }
    });
  }

  isCloturee(urgence: Urgence): boolean {
    return urgence.etat === 'CLOTURE';
  }

  isUrgent(urgence: Urgence): boolean {
    return urgence.priorite === 'URGENT';
  }

  hasRecommandation(urgence: Urgence): boolean {
    return !!urgence.recommandationDirection && urgence.recommandationDirection.trim().length > 0;
  }

  getRecommandationBadgeClass(urgence: Urgence): string {
    if (!urgence.recommandationDirection) return '';
    const length = urgence.recommandationDirection.length;
    if (length < 50) return 'badge bg-success';
    if (length < 200) return 'badge bg-primary';
    return 'badge bg-secondary';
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

  // Dans urgence.service.ts - Ajouter cette méthode

getUrgencesByCurrentUser(pagination: PageRequest): Observable<PaginatedApiResponse<Urgence>> {
  console.log(`📄 Chargement page ${pagination.page + 1} des urgences de l'utilisateur courant`);

  this.loadingState.next(true);

  let params = new HttpParams()
    .set('page', pagination.page.toString())
    .set('size', pagination.size.toString());

  // Appeler l'endpoint spécifique pour les urgences de l'utilisateur
  // Adaptez l'URL selon votre backend
  return this.http.get<PaginatedApiResponse<Urgence>>(`${this.baseUrl}/user-urgences`, {
    headers: this.getHeaders(),
    params: params,
    observe: 'response'
  }).pipe(
    tap(response => {
      if (response.body?.data) {
        console.log('✅ Urgences utilisateur récupérées:', {
          total: response.body.data.totalElements,
          page: response.body.data.number + 1,
          pages: response.body.data.totalPages
        });

        this.currentDataSubject.next(response.body);

        this.paginationState.next({
          ...this.paginationState.value,
          page: pagination.page,
          size: pagination.size
        });
      }
    }),
    map(response => response.body as PaginatedApiResponse<Urgence>),
    catchError(this.handleError),
    finalize(() => this.loadingState.next(false))
  );
}
}