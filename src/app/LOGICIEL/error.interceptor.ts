import { Injectable } from '@angular/core';
import {
  HttpRequest,
  HttpHandler,
  HttpEvent,
  HttpInterceptor,
  HttpErrorResponse
} from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { Router } from '@angular/router';
import { AuthService } from './PAGES/Auth/auth.service';

@Injectable()
export class ErrorInterceptor implements HttpInterceptor {
  constructor(
    private router: Router,
    private authService: AuthService
  ) {}

  intercept(request: HttpRequest<unknown>, next: HttpHandler): Observable<HttpEvent<unknown>> {
    return next.handle(request).pipe(
      catchError((error: HttpErrorResponse) => {
        if (error.status === 401) {
          // Token expiré ou invalide
          this.authService.logout();
          this.router.navigate(['/login'], {
            queryParams: { sessionExpired: true }
          });
        } else if (error.status === 403) {
          // Accès refusé
          this.router.navigate(['/access-denied']);
        } else if (error.status === 0) {
          // Pas de connexion internet
          console.error('Pas de connexion au serveur');
          // Vous pouvez afficher un toast ou notification
        }

        return throwError(() => error);
      })
    );
  }
}