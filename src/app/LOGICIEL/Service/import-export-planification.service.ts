// import-export-planification.service.ts
import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders, HttpErrorResponse } from '@angular/common/http';
import { Observable, throwError, of, BehaviorSubject } from 'rxjs';
import { catchError, map, tap, switchMap } from 'rxjs/operators';
import { Router } from '@angular/router';
import { environment } from '../../../environments/environment.prod';
import { TokenService } from '../PAGES/Auth/token.service';
import { ApiResponse } from './prestation.service';

export interface ImportResult {
  success: boolean;
  blob?: Blob;
  fileName?: string;
  errorResponse?: any;
  isJsonError: boolean;
}

@Injectable({
  providedIn: 'root'
})
export class ImportExportPlanificationService {
  private baseUrl = `${environment.apiUrl}/prestation`;
  private authErrorSubject = new BehaviorSubject<boolean>(false);
  
  authError$ = this.authErrorSubject.asObservable();

  constructor(
    private http: HttpClient,
    private router: Router,
    private tokenService: TokenService
  ) {
    console.log('📊 ImportExportPlanificationService initialisé');
    console.log('🔧 Base URL:', this.baseUrl);
  }

  // ==================== MÉTHODES PRIVÉES D'AUTHENTIFICATION ====================

  private getHeaders(): HttpHeaders {
    const token = this.tokenService.getToken();
    
    let headers = new HttpHeaders({
      'Accept': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/vnd.ms-excel, application/json'
    });

    if (token) {
      headers = headers.set('Authorization', `Bearer ${token}`);
    }

    return headers;
  }

  private getFormDataHeaders(): HttpHeaders {
    const token = this.tokenService.getToken();
    
    let headers = new HttpHeaders({
      'Accept': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/vnd.ms-excel, application/json'
    });

    if (token) {
      headers = headers.set('Authorization', `Bearer ${token}`);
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
          service: 'import-export'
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

  private authenticatedRequest<T>(
    requestFn: () => Observable<T>,
    retryCount = 1
  ): Observable<T> {
    return requestFn().pipe(
      catchError((error: HttpErrorResponse) => {
        if (error.status === 401 && retryCount > 0) {
          return this.tryRefreshToken().pipe(
            switchMap(refreshSuccess => {
              if (refreshSuccess) {
                return requestFn();
              } else {
                this.handleAuthError('Session expirée');
                return throwError(() => error);
              }
            }),
            catchError(() => {
              this.handleAuthError('Impossible de rafraîchir la session');
              return throwError(() => error);
            })
          );
        }
        
        if (error.status === 401) {
          this.handleAuthError('Non authentifié');
        }
        
        return throwError(() => error);
      })
    );
  }

  // ==================== MÉTHODE D'IMPORT CORRIGÉE ====================

 /**
 * Importe un fichier Excel de planification
 * @param file Fichier Excel à importer
 * @returns Observable avec le résultat (ImportResult)
 */
importPlanification(file: File): Observable<ImportResult> {
  console.log(`📤 Import du fichier: ${file.name} (${(file.size / 1024).toFixed(2)} KB)`);
  
  const formData = new FormData();
  formData.append('file', file, file.name);

  return this.authenticatedRequest(() => 
    this.http.post(
      `${this.baseUrl}/import`,
      formData,
      {
        headers: this.getFormDataHeaders(),
        responseType: 'blob',
        observe: 'response'
      }
    ).pipe(
      map(response => {
        const contentType = response.headers.get('content-type') || '';
        const contentDisposition = response.headers.get('content-disposition') || '';
        
        console.log('📋 Détails de la réponse:', {
          status: response.status,
          contentType: contentType,
          contentDisposition: contentDisposition,
          blobSize: response.body?.size || 0
        });
        
        // Extraire le nom du fichier du header Content-Disposition
        let fileName = this.extractFileNameFromContentDisposition(contentDisposition);
        
        if (response.body instanceof Blob) {
          // Cas 1: La réponse est un fichier Excel (import partiel avec doublons)
          if (contentType.includes('spreadsheet') || 
              contentType.includes('octet-stream') ||
              (fileName && (fileName.endsWith('.xlsx') || fileName.endsWith('.xls')))) {
            
            console.log('✅ Réponse: Fichier Excel reçu');
            return {
              success: true,
              blob: response.body,
              fileName: fileName || `import_result_${new Date().toISOString().split('T')[0]}.xlsx`,
              isJsonError: false
            } as ImportResult;
          }
          
          // Cas 2: La réponse est du JSON (succès ou erreur)
          if (contentType.includes('application/json')) {
            console.log('📦 Réponse JSON reçue');
            
            // Lire le blob pour extraire le JSON
            const reader = new FileReader();
            
            // Retourner un observable pour la lecture asynchrone
            return new Observable<ImportResult>((subscriber) => {
              reader.onload = () => {
                try {
                  const jsonResponse = JSON.parse(reader.result as string);
                  console.log('📦 JSON parsé:', jsonResponse);
                  
                  // ✅ CORRECTION: Vérifier si c'est un succès (success === true)
                  if (jsonResponse.success === true) {
                    // Succès total - pas d'erreurs
                    subscriber.next({
                      success: true,
                      errorResponse: jsonResponse,
                      isJsonError: false
                    } as ImportResult);
                  } else if (jsonResponse.success === false) {
                    // Échec avec erreurs
                    subscriber.next({
                      success: false,
                      errorResponse: jsonResponse,
                      isJsonError: true
                    } as ImportResult);
                  } else {
                    // Format inconnu mais pas d'erreur explicite
                    // On considère comme un succès si pas d'erreurs
                    const hasErrors = jsonResponse.errors && jsonResponse.errors.length > 0;
                    subscriber.next({
                      success: !hasErrors,
                      errorResponse: jsonResponse,
                      isJsonError: hasErrors
                    } as ImportResult);
                  }
                  subscriber.complete();
                } catch (e) {
                  console.error('❌ Erreur de parsing JSON:', e);
                  subscriber.next({
                    success: false,
                    errorResponse: { message: 'Erreur de parsing de la réponse', raw: reader.result },
                    isJsonError: true
                  } as ImportResult);
                  subscriber.complete();
                }
              };
              reader.onerror = () => {
                console.error('❌ Erreur de lecture du fichier');
                subscriber.next({
                  success: false,
                  errorResponse: { message: 'Erreur de lecture de la réponse' },
                  isJsonError: true
                } as ImportResult);
                subscriber.complete();
              };
              
              if (!response.body) {
                subscriber.next({
                  success: false,
                  errorResponse: { message: 'Réponse vide du serveur' },
                  isJsonError: true
                } as ImportResult);
                subscriber.complete();
                return;
              }
              
              reader.readAsText(response.body);
            });
          }
        }
        
        // Cas 3: Réponse inattendue
        console.warn('⚠️ Type de réponse non reconnu:', contentType);
        return {
          success: false,
          errorResponse: { message: 'Type de réponse non reconnu', contentType: contentType },
          isJsonError: true
        } as ImportResult;
      }),
      switchMap(result => {
        // Si le résultat est un Observable (cas de la lecture JSON asynchrone)
        if (result instanceof Observable) {
          return result;
        }
        // Sinon retourner directement
        return of(result);
      }),
      catchError(error => {
        console.error('❌ Erreur import:', error);
        return this.handleImportHttpError(error);
      })
    )
  );
}
  /**
   * Extrait le nom du fichier du header Content-Disposition
   */
  private extractFileNameFromContentDisposition(contentDisposition: string): string | null {
    if (!contentDisposition) return null;
    
    // Pattern pour filename="..."
    const filenameMatch = contentDisposition.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/);
    if (filenameMatch && filenameMatch[1]) {
      let filename = filenameMatch[1].replace(/['"]/g, '');
      // Décoder l'URL encoding si nécessaire
      try {
        filename = decodeURIComponent(filename);
      } catch (e) {
        // Ignorer
      }
      return filename;
    }
    
    return null;
  }

  /**
   * Gère les erreurs HTTP de l'import
   */
  private handleImportHttpError(error: HttpErrorResponse): Observable<ImportResult> {
    console.error('📋 Traitement erreur HTTP:', error.status, error.statusText);
    
    // Erreur 400 - Bad Request (validation)
    if (error.status === 400) {
      if (error.error instanceof Blob) {
        const reader = new FileReader();
        return new Observable<ImportResult>((subscriber) => {
          reader.onload = () => {
            try {
              const errorResponse = JSON.parse(reader.result as string);
              subscriber.next({
                success: false,
                errorResponse: errorResponse,
                isJsonError: true
              });
              subscriber.complete();
            } catch (e) {
              subscriber.next({
                success: false,
                errorResponse: { message: error.statusText || 'Erreur de validation' },
                isJsonError: true
              });
              subscriber.complete();
            }
          };
          reader.onerror = () => {
            subscriber.next({
              success: false,
              errorResponse: { message: 'Erreur de validation du fichier' },
              isJsonError: true
            });
            subscriber.complete();
          };
          reader.readAsText(error.error);
        });
      }
      
      return of({
        success: false,
        errorResponse: { message: error.error?.message || 'Erreur de validation du fichier' },
        isJsonError: true
      });
    }
    
    // Erreur 500 - Internal Server Error
    if (error.status === 500) {
      if (error.error instanceof Blob) {
        const reader = new FileReader();
        return new Observable<ImportResult>((subscriber) => {
          reader.onload = () => {
            try {
              const errorResponse = JSON.parse(reader.result as string);
              subscriber.next({
                success: false,
                errorResponse: errorResponse,
                isJsonError: true
              });
              subscriber.complete();
            } catch (e) {
              subscriber.next({
                success: false,
                errorResponse: { message: 'Erreur serveur interne' },
                isJsonError: true
              });
              subscriber.complete();
            }
          };
          reader.readAsText(error.error);
        });
      }
      
      return of({
        success: false,
        errorResponse: { message: 'Erreur serveur interne' },
        isJsonError: true
      });
    }
    
    // Autres erreurs
    return of({
      success: false,
      errorResponse: { 
        message: error.message || 'Erreur lors de l\'import',
        status: error.status
      },
      isJsonError: true
    });
  }

  /**
   * Génère un fichier Excel de planification (modèle)
   * @returns Observable avec le blob du fichier Excel
   */
  genererExcel(): Observable<{ blob: Blob; fileName: string }> {
    console.log('📥 Génération du fichier Excel...');

    return this.authenticatedRequest(() => 
      this.http.get(`${this.baseUrl}/genererExcel`, {
        headers: this.getHeaders(),
        responseType: 'blob',
        observe: 'response'
      }).pipe(
        map(response => {
          console.log('✅ Fichier Excel généré:', {
            status: response.status,
            size: response.body?.size || 0,
            type: response.headers.get('content-type')
          });
          
          if (!response.body) {
            throw new Error('Aucune donnée reçue');
          }
          
          const contentType = response.headers.get('content-type') || '';
          const contentDisposition = response.headers.get('content-disposition') || '';
          let fileName = this.extractFileNameFromContentDisposition(contentDisposition);
          
          if (!fileName) {
            fileName = `modele_planification_${new Date().toISOString().split('T')[0]}.xlsx`;
          }
          
          if (contentType.includes('application/json')) {
            // C'est une erreur
            const reader = new FileReader();
            let errorMsg = 'Erreur serveur';
            reader.onload = () => {
              try {
                const error = JSON.parse(reader.result as string);
                errorMsg = error.message || error.description || 'Erreur serveur';
              } catch (e) {}
              throw new Error(errorMsg);
            };
            if (!response.body) {
              throw new Error('Réponse vide du serveur');
            }

            reader.readAsText(response.body);
            throw new Error('Erreur serveur');
          }
          
          return { blob: response.body, fileName: fileName };
        }),
        catchError(error => {
          console.error('❌ Erreur génération Excel:', error);
          return throwError(() => error);
        })
      )
    );
  }

  /**
   * Télécharge un blob en tant que fichier
   */
  downloadBlob(blob: Blob, filename: string): void {
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    }, 100);
  }

  /**
   * Alias de compatibilité utilisé par certains composants.
   */
  downloadExcel(): Observable<{ blob: Blob; fileName: string }> {
    return this.genererExcel();
  }

  /**
   * Télécharge le modèle Excel
   */
  downloadModeleExcel(): void {
    console.log('📥 Téléchargement du modèle Excel...');
    
    this.genererExcel().subscribe({
      next: ({ blob, fileName }) => {
        this.downloadBlob(blob, fileName);
        console.log('✅ Modèle Excel téléchargé avec succès');
      },
      error: (error) => {
        console.error('❌ Erreur téléchargement modèle:', error);
        // Propager l'erreur pour gestion dans le composant
        throw error;
      }
    });
  }

  /**
   * Valide le fichier avant import
   */
  validateFile(file: File): { valid: boolean; message?: string } {
    if (!file) {
      return { valid: false, message: 'Aucun fichier sélectionné' };
    }

    const allowedExtensions = ['.xlsx', '.xls', '.csv'];
    const fileName = file.name.toLowerCase();
    const hasValidExtension = allowedExtensions.some(ext => fileName.endsWith(ext));
    
    if (!hasValidExtension) {
      return { 
        valid: false, 
        message: `Format de fichier non supporté. Utilisez: ${allowedExtensions.join(', ')}` 
      };
    }

    const maxSize = 10 * 1024 * 1024; // 10MB
    if (file.size > maxSize) {
      return { 
        valid: false, 
        message: `Le fichier est trop volumineux (max ${maxSize / (1024 * 1024)}MB)` 
      };
    }

    if (file.size === 0) {
      return { 
        valid: false, 
        message: 'Le fichier est vide' 
      };
    }

    return { valid: true };
  }

  /**
   * Méthode utilitaire pour vérifier si une réponse est un fichier Excel
   */
  isExcelResponse(contentType: string, fileName?: string): boolean {
    if (contentType.includes('spreadsheet') || contentType.includes('octet-stream')) {
      return true;
    }
    if (fileName && (fileName.endsWith('.xlsx') || fileName.endsWith('.xls'))) {
      return true;
    }
    return false;
  }

  /**
   * Méthode utilitaire pour vérifier si une réponse est une erreur JSON
   */
  isJsonErrorResponse(contentType: string): boolean {
    return contentType.includes('application/json');
  }
}
