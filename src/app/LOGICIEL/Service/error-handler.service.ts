import { Injectable } from '@angular/core';
import Swal from 'sweetalert2';
import { environment } from '../../../environments/environment.prod';

@Injectable({
  providedIn: 'root'
})
export class ErrorHandlerService {
  showInfo(arg0: string, arg1: string) {
    throw new Error('Method not implemented.');
  }
  
  /**
   * Affiche une erreur SweetAlert avec tous les détails du backend
   */
  showBackendError(error: any, customTitle: string = 'Erreur'): void {
    console.error('❌ Erreur backend:', error);
    console.error('❌ Erreur backend DÉTAILS COMPLETS:', {
    error: error,
    status: error?.status,
    statusText: error?.statusText,
    message: error?.message,
    errorObject: error?.error,
    errorString: JSON.stringify(error)
  });
    
    // ✅ NE PAS afficher d'erreur pour les 409 (Conflit) car elles sont gérées séparément
    if (error.status === 409) {
      console.log('⚠️ Erreur 409 ignorée par ErrorHandler (gérée par le composant)');
      return;
    }
    
    // ✅ NE PAS afficher d'erreur si l'utilisateur a annulé
    if (error === 'cancelled' || error?.message === 'cancelled') {
      console.log('⏹️ Opération annulée par l\'utilisateur');
      return;
    }
    
    const errorDetails = this.extractErrorDetails(error);
    const userMessage = this.getUserFriendlyMessage(error);
    
    Swal.fire({
      title: customTitle,
      html: this.formatErrorHtml(errorDetails, userMessage),
      icon: 'error',
      confirmButtonText: 'Compris',
      confirmButtonColor: '#d33',
      width: '600px',
      customClass: {
        popup: 'swal-error-popup',
        htmlContainer: 'swal-error-container'
      }
    });
  }

  /**
   * Affiche une erreur de validation (saisie de champ)
   */
  showValidationError(errors: any[]): void {
    Swal.fire({
      title: 'Erreur de saisie',
      html: `
        <div style="text-align: left;">
          <div style="background: #f8d7da; color: #721c24; padding: 12px; border-radius: 5px; margin-bottom: 15px;">
            <strong>⚠️ Veuillez bien remplir les champs</strong>
          </div>
          ${this.formatValidationErrors(errors)}
        </div>
      `,
      icon: 'warning',
      confirmButtonText: 'Corriger',
      confirmButtonColor: '#f0ad4e',
      width: '500px'
    });
  }

  /**
   * Affiche une erreur de chargement de données
   */
  showDataLoadError(): void {
    Swal.fire({
      title: 'Erreur de Chargement',
      html: `
        <div style="text-align: center;">
          <div style="background: #f8d7da; color: #721c24; padding: 15px; border-radius: 5px;">
            <strong style="font-size: 1.2em;">📡 Erreur de Chargement de Données</strong>
            <p style="margin-top: 10px;">Veuillez vérifier votre connexion internet</p>
          </div>
        </div>
      `,
      icon: 'error',
      confirmButtonText: 'Réessayer',
      confirmButtonColor: '#007bff'
    });
  }

  /**
   * Affiche une erreur de connexion au serveur
   */
  showConnectionError(): void {
    Swal.fire({
      title: 'Erreur de Connexion',
      html: `
        <div style="text-align: center;">
          <div style="background: #f8d7da; color: #721c24; padding: 15px; border-radius: 5px;">
            <strong style="font-size: 1.2em;">🔌 Erreur de connexion au serveur</strong>
            <p style="margin-top: 10px;">Veuillez vérifier votre connexion internet et réessayer</p>
          </div>
        </div>
      `,
      icon: 'error',
      confirmButtonText: 'Réessayer',
      confirmButtonColor: '#007bff'
    });
  }

  /**
   * Affiche une erreur de login
   */
  showLoginError(): void {
    Swal.fire({
      title: 'Échec de connexion',
      html: `
        <div style="text-align: center;">
          <div style="background: #f8d7da; color: #721c24; padding: 15px; border-radius: 5px;">
            <strong style="font-size: 1.2em;">🔐 Identifiants incorrects</strong>
            <p style="margin-top: 10px;">Mot de passe ou nom d'utilisateur incorrect</p>
          </div>
        </div>
      `,
      icon: 'error',
      confirmButtonText: 'Réessayer',
      confirmButtonColor: '#d33'
    });
  }

  /**
   * Affiche une notification de succès
   */
  showSuccess(message: string, title: string = 'Succès'): void {
    Swal.fire({
      title: title,
      text: message,
      icon: 'success',
      timer: 2000,
      showConfirmButton: false,
      position: 'top-end',
      toast: true
    });
  }

  /**
   * Affiche une confirmation
   */
  showConfirmation(options: {
    title: string,
    html: string,
    confirmButtonText?: string,
    cancelButtonText?: string,
    icon?: 'warning' | 'question' | 'info'
  }): Promise<any> {
    return Swal.fire({
      title: options.title,
      html: options.html,
      icon: options.icon || 'question',
      showCancelButton: true,
      confirmButtonText: options.confirmButtonText || 'Oui, confirmer',
      cancelButtonText: options.cancelButtonText || 'Annuler',
      confirmButtonColor: '#28a745',
      cancelButtonColor: '#6c757d',
      reverseButtons: true
    });
  }

  /**
   * Extrait tous les détails de l'erreur
   */
  private extractErrorDetails(error: any): any {
    const details: any = {
      message: 'Erreur inconnue',
      code: null,
      status: null,
      description: null,
      errors: [],
      timestamp: new Date().toLocaleString('fr-FR'),
      path: null
    };

    if (!error) return details;

    if (error.error) {
      details.status = error.status;
      details.statusText = error.statusText;
      
      const errorData = error.error;
      
      if (typeof errorData === 'string') {
        details.message = errorData;
      } else {
        details.message = errorData.message || errorData.error || errorData.description || error.message;
        details.code = errorData.code;
        details.description = errorData.description;
        details.path = errorData.path;
        
        if (errorData.errors) {
          if (Array.isArray(errorData.errors)) {
            details.errors = errorData.errors;
          } else if (typeof errorData.errors === 'object') {
            details.errors = Object.entries(errorData.errors).map(([field, messages]) => ({
              field,
              messages: Array.isArray(messages) ? messages : [messages]
            }));
          }
        }
      }
    } else {
      details.message = error.message || error.description || 'Erreur technique';
    }

    return details;
  }

  /**
   * Obtient un message utilisateur convivial basé sur le type d'erreur
   */
  private getUserFriendlyMessage(error: any): string {
    if (!error) return 'Erreur technique';
    
    // ✅ NE PAS générer de message pour les 409
    if (error.status === 409) {
      return ''; // Ne pas afficher de message pour les 409
    }
    
    // Erreur de connexion réseau
    if (error.status === 0 || error.message === 'Http failure response for (unknown url): 0 Unknown Error') {
      return '🔌 Erreur de connexion au serveur. Veuillez vérifier votre connexion internet.';
    }
    
    // Erreur 401 - Non autorisé (login)
    if (error.status === 401) {
      return '🔐 Mot de passe ou nom d\'utilisateur incorrect.';
    }
    
    // Erreur 403 - Accès interdit
    if (error.status === 403) {
      return '🚫 Accès non autorisé. Vous n\'avez pas les permissions nécessaires.';
    }
    
    // Erreur 404 - Non trouvé
    if (error.status === 404) {
      return '🔍 Ressource non trouvée. Veuillez réessayer plus tard.';
    }
    
    // Erreur 400 - Mauvaise requête (validation)
    if (error.status === 400) {
      return '⚠️ Veuillez bien remplir les champs du formulaire.';
    }
    
    // Erreur 500 - Serveur interne
    if (error.status === 500) {
      return '🔧 Erreur serveur. Veuillez réessayer plus tard.';
    }
    
    return '📡 Erreur de Chargement de Données. Veuillez vérifier votre connexion.';
  }

  /**
   * Formate l'erreur en HTML pour SweetAlert
   */
  private formatErrorHtml(details: any, userMessage?: string): string {
    let html = `
      <div style="text-align: left; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-height: 500px; overflow-y: auto;">
    `;

    // Message utilisateur convivial
    if (userMessage) {
      html += `
        <div style="background: #f8d7da; color: #721c24; padding: 12px; border-radius: 5px; margin-bottom: 15px; border-left: 4px solid #dc3545;">
          <strong style="font-size: 1.1em;">${this.escapeHtml(userMessage)}</strong>
        </div>
      `;
    } else if (details.message && details.status !== 409) { // ✅ Ne pas afficher le message pour 409
      html += `
        <div style="background: #f8d7da; color: #721c24; padding: 12px; border-radius: 5px; margin-bottom: 15px; border-left: 4px solid #dc3545;">
          <strong style="font-size: 1.1em;">${this.escapeHtml(details.message)}</strong>
        </div>
      `;
    }

    

    html += `<table style="width: 100%; border-collapse: collapse; margin-bottom: 15px; font-size: 0.9em;">`;

    if (details.code) {
      html += this.addInfoRow('Code', details.code, '🔢');
    }
    
    if (details.status && details.status !== 409) { // ✅ Ne pas afficher le statut pour 409
      html += this.addInfoRow('Statut HTTP', `${details.status} ${details.statusText || ''}`, '🌐');
    }
    if (details.description && details.status !== 409) { // ✅ Ne pas afficher la description pour 409
      html += this.addInfoRow('Description', details.description, '📝');
    }
    if (details.timestamp) {
      html += this.addInfoRow('Date', details.timestamp, '⏱️');
    }
    if (details.path) {
      html += this.addInfoRow('Chemin', details.path, '📍');
    }

    html += `</table>`;

    // ✅ Ne pas afficher les détails d'erreur pour les 409
    if (details.errors && details.errors.length > 0 && details.status !== 409) {
      html += `
        <div style="margin-top: 15px;">
          <h4 style="color: #dc3545; border-bottom: 2px solid #dc3545; padding-bottom: 5px; margin-bottom: 10px;">
            📋 Détails des erreurs (${details.errors.length})
          </h4>
          <div style="background: #f8f9fa; border-radius: 5px; padding: 10px;">
      `;

      details.errors.forEach((err: any, index: number) => {
        if (err.field) {
          html += `
            <div style="margin-bottom: 12px; border-left: 3px solid #ffc107; padding-left: 10px;">
              <strong style="color: #856404;">Champ: ${this.escapeHtml(err.field)}</strong>
              <ul style="margin-top: 5px; margin-bottom: 0; color: #721c24;">
          `;
          (Array.isArray(err.messages) ? err.messages : [err.messages]).forEach((msg: string) => {
            html += `<li style="list-style-type: disc; margin-left: 20px;">${this.escapeHtml(msg)}</li>`;
          });
          html += `</ul></div>`;
        } else {
          html += `
            <div style="background: ${index % 2 === 0 ? '#f1f1f1' : 'white'}; padding: 8px; border-radius: 3px; margin-bottom: 5px;">
              ${this.escapeHtml(typeof err === 'string' ? err : JSON.stringify(err))}
            </div>
          `;
        }
      });

      html += `</div></div>`;
    }

    if (!environment.production && details.stack && details.status !== 409) {
      html += `
        <div style="margin-top: 20px;">
          <details>
            <summary style="color: #6c757d; cursor: pointer;">🔧 Stack trace</summary>
            <pre style="background: #f8f9fa; padding: 10px; border-radius: 5px; font-size: 0.8em; max-height: 200px; overflow: auto;">${this.escapeHtml(details.stack)}</pre>
          </details>
        </div>
      `;
    }

    html += `</div>`;
    return html;
  }

  /**
   * Formate les erreurs de validation
   */
  private formatValidationErrors(errors: any[]): string {
    let html = `
      <div style="text-align: left; max-height: 400px; overflow-y: auto;">
        <ul style="list-style: none; padding: 0;">
    `;

    errors.forEach((error, index) => {
      html += `
        <li style="margin-bottom: 12px; padding: 10px; background: ${index % 2 === 0 ? '#fff3cd' : '#fff'} ; border-left: 4px solid #ffc107; border-radius: 3px;">
          <strong style="color: #856404;">⚠️ ${this.escapeHtml(error.field || 'Erreur')}</strong>
          <div style="margin-top: 5px; color: #856404;">
            ${this.escapeHtml(error.message || error)}
          </div>
        </li>
      `;
    });

    html += `</ul></div>`;
    return html;
  }

  /**
   * Ajoute une ligne d'information dans le tableau
   */
  private addInfoRow(label: string, value: any, icon: string = '•'): string {
    if (!value) return '';
    return `
      <tr style="border-bottom: 1px solid #dee2e6;">
        <td style="padding: 8px 5px; width: 30%; font-weight: bold; color: #495057;">${icon} ${label}</td>
        <td style="padding: 8px 5px; color: #212529;">${this.escapeHtml(value.toString())}</td>
      </tr>
    `;
  }

  /**
   * Échappe les caractères HTML pour éviter les injections XSS
   */
  private escapeHtml(text: string): string {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }
}