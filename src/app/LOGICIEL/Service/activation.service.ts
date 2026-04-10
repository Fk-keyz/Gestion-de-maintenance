import { Injectable } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { Observable, catchError, throwError } from 'rxjs';
import { environment } from '../../../environments/environment.prod';

export interface VerificationResponse {
  valid: boolean;
  userPublicId?: string;      // ✅ NOUVEAU - Le publicId est ici !
  message: string;
  user?: any;
}

export interface ActivationResponse {
  fullName?: string;
  username?: string;
  password?: string;
  roles?: string;
  enable?: boolean;
  premiereConnexion?: boolean;
  filiale?: string;
  email?: string;
  reset?: string | null;
  publicId?: string | null;
}

@Injectable({
  providedIn: 'root'
})
export class ActivationService {
  private apiUrl = environment.apiUrl;

  constructor(private http: HttpClient) {}

  /**
   * ✅ ÉTAPE 1 - VÉRIFICATION DU LIEN
   * GET /api/v1/verifierLien/{resetToken}
   * 
   * Réponse backend:
   * {
   *   "valid": true,
   *   "userPublicId": "0593d73c-c86f-4bd2-a3d0-76acae428294",
   *   "message": "Lien valide"
   * }
   */
  verifierLien(resetToken: string): Observable<VerificationResponse> {
    const url = `${this.apiUrl}/verifierLien/${resetToken}`;
    
    console.log('🔍 [GET] Vérification lien - resetToken:', resetToken);
    console.log('📍 URL:', url);
    
    return this.http.get<VerificationResponse>(url).pipe(
      catchError((error: HttpErrorResponse) => {
        console.error('❌ Erreur vérification lien:', error);
        
        // Gestion spéciale pour erreur 401 avec body valide
        if (error.status === 401 && error.error) {
          try {
            const data = typeof error.error === 'string' ? JSON.parse(error.error) : error.error;
            if (data.valid === true && data.userPublicId) {
              console.log('⚠️ Contournement 401 - Lien valide détecté');
              return throwError(() => ({
                valid: true,
                userPublicId: data.userPublicId,
                message: data.message || 'Lien valide'
              }));
            }
          } catch (e) {
            // Ignorer erreur de parsing
          }
        }
        
        let message = 'Erreur de vérification du lien';
        if (error.status === 404) message = 'Lien invalide ou expiré';
        if (error.status === 0) message = 'Impossible de contacter le serveur';
        
        return throwError(() => new Error(message));
      })
    );
  }

  /**
   * ✅ ÉTAPE 2 - ACTIVATION DU COMPTE (PREMIÈRE CONNEXION)
   * PUT /api/v1/users/change_password_first_connexion/{publicId}
   * 
   * IMPORTANT: 
   * - L'ID dans l'URL est le publicId de l'utilisateur (userPublicId)
   * - Le body NE DOIT contenir QUE le nouveau mot de passe
   * - PAS de currentPassword, PAS de userId dans le body
   * - PAS de token JWT (endpoint public)
   */
  changerMotDePassePremiereConnexion(publicId: string, newPassword: string): Observable<ActivationResponse> {
    const url = `${this.apiUrl}/users/change_password_first_connexion/${publicId}`;
    
    const headers = new HttpHeaders({
      'Content-Type': 'application/json'
      // ✅ AUCUN token JWT - endpoint public
    });

    // ✅ Body CORRECT pour une première connexion
    // ❌ NE PAS envoyer currentPassword, userId, etc.
    const body = {
      newPassword: newPassword
    };

    console.log('🔐 [PUT] Activation compte - publicId:', publicId);
    console.log('📍 URL:', url);
    console.log('📦 Body:', { newPassword: '********' });

    return this.http.put<ActivationResponse>(url, body, { headers }).pipe(
      catchError((error: HttpErrorResponse) => {
        console.error('❌ Erreur activation:', error);
        
        let message = 'Erreur lors de l\'activation du compte';
        
        if (error.status === 400) {
          message = 'Mot de passe invalide. Il doit contenir au moins 8 caractères.';
        } else if (error.status === 404) {
          message = 'Utilisateur non trouvé. Le lien est peut-être expiré.';
        } else if (error.status === 409) {
          message = 'Ce compte a déjà été activé.';
        } else if (error.status === 0) {
          message = 'Impossible de contacter le serveur.';
        }
        
        return throwError(() => new Error(message));
      })
    );
  }

  /**
   * ✅ Alias pour activerCompte
   */
  activerCompte(publicId: string, password: string): Observable<ActivationResponse> {
    return this.changerMotDePassePremiereConnexion(publicId, password);
  }
}