// services/email-configuration.service.ts
import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders, HttpErrorResponse } from '@angular/common/http';
import { Observable, throwError, BehaviorSubject } from 'rxjs';
import { catchError, tap } from 'rxjs/operators';
import { Router } from '@angular/router';
import { TokenService } from '../PAGES/Auth/token.service';
import { environment } from '../../../environments/environment.prod';
import { ApiResponse, EmailConfiguration, EmailConfigurationListResponse, EmailConfigurationResponse } from './email-configuration';


@Injectable({
  providedIn: 'root'
})
export class EmailConfigurationService {
  private apiUrl = `${environment.apiUrl}/emailConfiguration`;
  
  private authErrorSubject = new BehaviorSubject<boolean>(false);
  authError$ = this.authErrorSubject.asObservable();

  constructor(
    private http: HttpClient,
    private router: Router,
    private tokenService: TokenService
  ) {
    console.log('📧 EmailConfigurationService initialisé');
  }

  /**
   * Obtenir les headers avec le token JWT
   */
  private getHeaders(): HttpHeaders {
    const token = this.tokenService.getToken();
    
    let headers = new HttpHeaders({
      'Content-Type': 'application/json',
      'Accept': 'application/hal+json'
    });

    if (token) {
      headers = headers.set('Authorization', `Bearer ${token}`);
    }

    return headers;
  }

  /**
   * Gestion centralisée des erreurs
   */
  private handleError(error: HttpErrorResponse): Observable<never> {
    console.error('❌ Erreur API EmailConfiguration:', error);
    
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
        errorMessage = 'Session expirée - Veuillez vous reconnecter';
        this.authErrorSubject.next(true);
        setTimeout(() => {
          this.router.navigate(['/login']);
        }, 1000);
        break;
      case 403:
        errorMessage = 'Accès non autorisé';
        break;
      case 404:
        errorMessage = 'Configuration email non trouvée';
        break;
      case 409:
        errorMessage = 'Cette configuration existe déjà';
        break;
      case 422:
        errorMessage = 'Données invalides';
        break;
    }
    
    return throwError(() => ({
      message: errorMessage,
      status: error.status
    }));
  }

  /**
   * Récupérer toutes les configurations
   * GET /api/v1/emailConfiguration/all
   */
  getAllConfigurations(): Observable<EmailConfigurationListResponse> {
    console.log('📧 Récupération de toutes les configurations');
    
    return this.http.get<EmailConfigurationListResponse>(
      `${this.apiUrl}/all`, 
      { headers: this.getHeaders() }
    ).pipe(
      tap(response => {
        if (response.code === 200) {
          console.log('✅ Configurations récupérées:', response.data);
        }
      }),
      catchError(this.handleError)
    );
  }

  /**
   * Récupérer une configuration par son publicId
   * GET /api/v1/emailConfiguration/get/{publicId}
   */
  getConfigurationByPublicId(publicId: string): Observable<EmailConfigurationResponse> {
    console.log(`📧 Récupération configuration ${publicId}`);
    
    return this.http.get<EmailConfigurationResponse>(
      `${this.apiUrl}/get/${publicId}`, 
      { headers: this.getHeaders() }
    ).pipe(
      tap(response => {
        if (response.code === 200) {
          console.log('✅ Configuration récupérée:', response.data);
        }
      }),
      catchError(this.handleError)
    );
  }

  /**
   * Ajouter une nouvelle configuration
   * POST /api/v1/emailConfiguration/save
   */
  createConfiguration(configuration: Omit<EmailConfiguration, 'id' | 'publicId' | 'createdAt' | 'updatedAt' | 'status'>): Observable<EmailConfigurationResponse> {
    console.log('📧 Création configuration:', configuration);
    
    // Valeurs par défaut
    const configToSend = {
      ...configuration,
      actif: configuration.actif ?? false,
      smtpAuth: configuration.smtpAuth ?? true,
      startTls: configuration.startTls ?? false,
      protocol: configuration.protocol || 'SMTP'
    };

    return this.http.post<EmailConfigurationResponse>(
      `${this.apiUrl}/save`, 
      configToSend, 
      { headers: this.getHeaders() }
    ).pipe(
      tap(response => {
        if (response.code === 200) {
          console.log('✅ Configuration créée:', response.data);
        }
      }),
      catchError(this.handleError)
    );
  }

  /**
   * Mettre à jour une configuration
   * PUT /api/v1/emailConfiguration/update/{publicId}
   */
  updateConfiguration(publicId: string, configuration: Partial<EmailConfiguration>): Observable<EmailConfigurationResponse> {
    console.log(`📧 Mise à jour configuration ${publicId}:`, configuration);
    
    return this.http.put<EmailConfigurationResponse>(
      `${this.apiUrl}/update/${publicId}`, 
      configuration, 
      { headers: this.getHeaders() }
    ).pipe(
      tap(response => {
        if (response.code === 200) {
          console.log('✅ Configuration mise à jour:', response.data);
        }
      }),
      catchError(this.handleError)
    );
  }

  /**
   * Activer une configuration
   * GET /api/v1/emailConfiguration/enabled/{publicId}
   */
  enableConfiguration(publicId: string): Observable<ApiResponse<any>> {
    console.log(`✅ Activation configuration ${publicId}`);
    
    return this.http.get<ApiResponse<any>>(
      `${this.apiUrl}/enabled/${publicId}`, 
      { headers: this.getHeaders() }
    ).pipe(
      tap(response => {
        if (response.code === 200) {
          console.log('✅ Configuration activée');
        }
      }),
      catchError(this.handleError)
    );
  }

  /**
   * Désactiver une configuration
   * GET /api/v1/emailConfiguration/disabled/{publicId}
   */
  disableConfiguration(publicId: string): Observable<ApiResponse<any>> {
    console.log(`❌ Désactivation configuration ${publicId}`);
    
    return this.http.get<ApiResponse<any>>(
      `${this.apiUrl}/disabled/${publicId}`, 
      { headers: this.getHeaders() }
    ).pipe(
      tap(response => {
        if (response.code === 200) {
          console.log('✅ Configuration désactivée');
        }
      }),
      catchError(this.handleError)
    );
  }

  /**
   * Supprimer une configuration
   * GET /api/v1/emailConfiguration/delete/{publicId}
   */
  deleteConfiguration(publicId: string): Observable<ApiResponse<any>> {
    console.log(`🗑️ Suppression configuration ${publicId}`);
    
    return this.http.get<ApiResponse<any>>(
      `${this.apiUrl}/delete/${publicId}`, 
      { headers: this.getHeaders() }
    ).pipe(
      tap(response => {
        if (response.code === 200) {
          console.log('✅ Configuration supprimée');
        }
      }),
      catchError(this.handleError)
    );
  }

  /**
   * Tester la connexion à l'API
   */
  testConnection(): Observable<any> {
    return this.http.get(`${this.apiUrl}/all`, {
      headers: this.getHeaders()
    }).pipe(
      tap(response => console.log('🔧 Test connexion réussi:', response)),
      catchError(this.handleError)
    );
  }

  /**
   * Debug: afficher l'état du service
   */
  debugStatus(): void {
    console.group('🔍 Debug EmailConfigurationService');
    console.log('API URL:', this.apiUrl);
    console.log('Token présent:', !!this.tokenService.getToken());
    console.log('Headers:', this.getHeaders());
    console.groupEnd();
  }
}