import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders, HttpErrorResponse } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { catchError, tap } from 'rxjs/operators';
import { ChangePasswordRequest, ChangePasswordResponse, User } from '../Model/user';

@Injectable({
  providedIn: 'root'
})
export class ChangePasswordService {
  private apiUrl = '/api/v1/users';

  constructor(private http: HttpClient) {}

  // Récupérer les informations de l'utilisateur
  getUserById(userId: string): Observable<User> {
    const url = `${this.apiUrl}/${userId}`;
    
    console.log('🔍 Récupération utilisateur:', url);
    
    return this.http.get<User>(url).pipe(
      tap(user => {
        console.log('✅ Utilisateur récupéré:', user);
      }),
      catchError(this.handleError)
    );
  }

  // Changer le mot de passe
  changePassword(userId: string, data: ChangePasswordRequest): Observable<ChangePasswordResponse> {
    const url = `${this.apiUrl}/change_password/${userId}`;
    
    const headers = new HttpHeaders({
      'Content-Type': 'application/json'
    });

    return this.http.put<ChangePasswordResponse>(url, data, { headers }).pipe(
      tap(response => {
        console.log('✅ Mot de passe changé:', response);
      }),
      catchError(this.handleError)
    );
  }

  private handleError(error: HttpErrorResponse) {
    console.error('❌ Erreur HTTP:', error);
    
    let errorMessage = 'Une erreur est survenue';
    
    if (error.error instanceof ErrorEvent) {
      errorMessage = `Erreur: ${error.error.message}`;
    } else {
      console.error(`Code: ${error.status}, Message: ${error.message}`);
      
      if (error.status === 404) {
        errorMessage = 'Utilisateur non trouvé.';
      } else if (error.status === 400) {
        errorMessage = 'Données invalides.';
      } else if (error.status === 500) {
        errorMessage = 'Erreur serveur.';
      } else {
        errorMessage = `Erreur ${error.status}: ${error.message}`;
      }
    }
    
    return throwError(() => new Error(errorMessage));
  }
}