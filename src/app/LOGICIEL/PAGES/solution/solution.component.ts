import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Subject } from 'rxjs';
import { takeUntil, debounceTime, distinctUntilChanged } from 'rxjs/operators';
import Swal from 'sweetalert2';

import { Solution, SolutionRequest, PaginatedApiResponse } from '../../Model/solution';
import { SolutionService } from '../../Service/solution.service';

@Component({
  selector: 'app-solution',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, FormsModule],
  templateUrl: './solution.component.html',
  styleUrls: ['./solution.component.css']
})
export class SolutionComponent implements OnInit, OnDestroy {
  // Données
  allSolutions: Solution[] = [];
  solutions: Solution[] = [];
  
  // États d'interface
  isEditing = false;
  loading = false;
  saving = false;
  
  // Sélection
  currentSolutionId: string | null = null;
  searchTerm = '';
  
  // Pagination (front-end)
  currentPage = 0;
  pageSize = 10;
  pageSizeOptions = [5, 10, 20, 50];
  totalElements = 0;
  totalPages = 0;
  
  // Formulaire
  solutionForm: FormGroup;
  
  // Gestion des abonnements
  private destroy$ = new Subject<void>();
  private searchSubject = new Subject<string>();

  constructor(
    private fb: FormBuilder,
    private solutionService: SolutionService
  ) {
    this.solutionForm = this.fb.group({
      nom: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(300)]]
    });
  }

  ngOnInit(): void {
    this.loadAllSolutions();
    
    this.searchSubject.pipe(
      debounceTime(500),
      distinctUntilChanged(),
      takeUntil(this.destroy$)
    ).subscribe(searchTerm => {
      this.performFrontEndSearch(searchTerm);
    });
    
    this.solutionService.loadingState$
      .pipe(takeUntil(this.destroy$))
      .subscribe(loading => {
        this.loading = loading;
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  get f() {
    return this.solutionForm.controls;
  }

  // ==================== MÉTHODES SWEETALERT ====================

  /**
   * Affiche un message de succès
   */
  private showSuccess(message: string, title: string = 'Succès'): void {
    Swal.fire({
      icon: 'success',
      title: title,
      text: message,
      timer: 2000,
      showConfirmButton: false,
      timerProgressBar: true
    });
  }

 /**
 * Affiche une erreur formatée à partir de la réponse du backend
 */
private showBackendError(error: any, defaultMessage: string = 'Une erreur est survenue'): void {
  console.error('Erreur reçue:', error);
  
  // Extraire le message d'erreur
  let errorMessage = error.message || error.error?.message || error.error?.description || defaultMessage;
  let errorDetails = error.details || error.error?.details || '';
  let statusCode = error.status || error.error?.statusCode || '';
  
  // Nettoyer le message (enlever les guillemets si présents)
  errorMessage = errorMessage.replace(/^["']|["']$/g, '');
  
  // Construire le HTML pour SweetAlert
  let htmlContent = `
    <div style="text-align: left;">
      <div class="alert alert-danger mb-3" style="background-color: #f8d7da; border-left: 4px solid #dc3545; padding: 12px; border-radius: 5px;">
        <i class="fas fa-exclamation-circle me-2" style="color: #721c24;"></i>
        <strong style="color: #721c24;">${this.escapeHtml(errorMessage)}</strong>
      </div>
  `;
  
  // Ajouter les détails si présents
  if (errorDetails) {
    htmlContent += `
      <div class="mt-3">
        <strong>📋 Détails :</strong>
        <div style="background-color: #f8f9fa; padding: 10px; border-radius: 5px; margin-top: 5px; font-size: 13px;">
          ${this.escapeHtml(errorDetails)}
        </div>
      </div>
    `;
  }
  
  // Ajouter le code d'erreur si présent
  if (statusCode) {
    htmlContent += `
      <div class="mt-2">
        <span class="badge bg-secondary">Code: ${statusCode}</span>
      </div>
    `;
  }
  
  htmlContent += `</div>`;
  
  Swal.fire({
    title: '❌ Erreur',
    html: htmlContent,
    icon: 'error',
    confirmButtonText: 'Fermer',
    confirmButtonColor: '#dc3545',
    width: '500px'
  });
}

  /**
   * Affiche une erreur de validation
   */
  private showValidationError(message: string): void {
    Swal.fire({
      title: '⚠️ Validation',
      html: `
        <div style="text-align: left;">
          <div class="alert alert-warning mb-0" style="background-color: #fff3cd; border-left: 4px solid #ffc107; padding: 12px; border-radius: 5px;">
            <i class="fas fa-exclamation-triangle me-2" style="color: #856404;"></i>
            <strong style="color: #856404;">${this.escapeHtml(message)}</strong>
          </div>
        </div>
      `,
      icon: 'warning',
      confirmButtonText: 'OK',
      confirmButtonColor: '#ffc107'
    });
  }

  /**
   * Affiche une confirmation de suppression
   */
  private showConfirmDelete(nom: string): Promise<boolean> {
    return Swal.fire({
      title: 'Confirmation de suppression',
      html: `
        <div class="text-center">
          <i class="fas fa-trash-alt" style="font-size: 48px; color: #dc3545; margin-bottom: 15px;"></i>
          <p>Êtes-vous sûr de vouloir supprimer la solution :</p>
          <p><strong>"${this.escapeHtml(nom)}"</strong></p>
          <p class="text-danger">Cette action est irréversible</p>
        </div>
      `,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Oui, supprimer',
      cancelButtonText: 'Annuler',
      confirmButtonColor: '#dc3545',
      cancelButtonColor: '#6c757d'
    }).then((result) => result.isConfirmed);
  }

  /**
   * Affiche un loader
   */
  private showLoading(message: string = 'Chargement en cours...'): void {
    Swal.fire({
      title: message,
      allowOutsideClick: false,
      didOpen: () => {
        Swal.showLoading();
      }
    });
  }

  /**
   * Ferme le loader
   */
  private closeLoading(): void {
    Swal.close();
  }

  /**
   * Affiche une information
   */
  private showInfo(message: string, title: string = 'Information'): void {
    Swal.fire({
      icon: 'info',
      title: title,
      text: message,
      confirmButtonText: 'OK',
      confirmButtonColor: '#3085d6'
    });
  }

  /**
   * Échappe les caractères HTML
   */
  private escapeHtml(str: string): string {
    if (!str) return '';
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // ==================== CHARGEMENT DES DONNÉES ====================

  loadAllSolutions(): void {
    this.loading = true;
    
    this.solutionService.getAllSolutions()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response: any) => {
          this.loading = false;
          if (response.code === 200 && response.data) {
            if (Array.isArray(response.data)) {
              this.allSolutions = response.data;
            } else if (response.data.content && Array.isArray(response.data.content)) {
              this.allSolutions = response.data.content;
            } else {
              this.allSolutions = [];
            }
            
            this.performFrontEndSearch(this.searchTerm);
          } else {
            this.showBackendError(response, 'Erreur lors du chargement');
            this.resetData();
          }
        },
        error: (error: any) => {
          this.loading = false;
          this.showBackendError(error, 'Erreur lors du chargement');
          this.resetData();
        }
      });
  }

  // ==================== RECHERCHE FRONT-END ====================

  onSearchInput(): void {
    this.searchSubject.next(this.searchTerm);
  }

  private performFrontEndSearch(searchTerm: string): void {
    if (!searchTerm || searchTerm.trim() === '') {
      this.solutions = [...this.allSolutions];
      this.totalElements = this.allSolutions.length;
      this.totalPages = Math.ceil(this.totalElements / this.pageSize);
      this.currentPage = 0;
      return;
    }

    const searchLower = searchTerm.toLowerCase().trim();
    const filteredSolutions = this.allSolutions.filter(solution => 
      solution.nom?.toLowerCase().includes(searchLower)
    );

    this.solutions = filteredSolutions;
    this.totalElements = filteredSolutions.length;
    this.totalPages = Math.ceil(this.totalElements / this.pageSize);
    
    if (this.currentPage >= this.totalPages && this.totalPages > 0) {
      this.currentPage = 0;
    }
    
    if (filteredSolutions.length === 0 && searchTerm.trim() !== '') {
      this.showInfo(`Aucune solution trouvée pour "${searchTerm}"`, 'Recherche');
    }
  }

  clearSearch(): void {
    this.searchTerm = '';
    this.currentPage = 0;
    this.performFrontEndSearch('');
  }

  refreshList(): void {
    this.searchTerm = '';
    this.currentPage = 0;
    this.loadAllSolutions();
  }

  // ==================== CRUD OPERATIONS ====================

  editSolution(solution: Solution): void {
    this.isEditing = true;
    this.currentSolutionId = solution.publicId;
    
    this.solutionForm.patchValue({
      nom: solution.nom
    });
    this.solutionForm.markAsUntouched();
  }

  async deleteSolution(publicId: string, nom: string): Promise<void> {
    const confirmed = await this.showConfirmDelete(nom);
    
    if (confirmed) {
      this.showLoading('Suppression en cours...');

      this.solutionService.deleteSolution(publicId)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (response: any) => {
            this.closeLoading();
            if (response.code === 200) {
              this.showSuccess('Solution supprimée avec succès');
              this.loadAllSolutions();
            } else {
              this.showBackendError(response, 'Erreur lors de la suppression');
            }
          },
          error: (error: any) => {
            this.closeLoading();
            this.showBackendError(error, 'Erreur lors de la suppression');
          }
        });
    }
  }

  saveSolution(): void {
    if (this.solutionForm.invalid || this.solutionForm.get('nom')?.value.trim() === '') {
      this.markFormGroupTouched(this.solutionForm);
      this.showValidationError('Veuillez remplir correctement tous les champs obligatoires');
      return;
    }

    this.saving = true;
    this.showLoading(this.isEditing ? 'Mise à jour en cours...' : 'Création en cours...');

    const solutionData: SolutionRequest = {
      nom: this.solutionForm.get('nom')?.value?.trim()
    };
    
    if (this.isEditing && this.currentSolutionId) {
      this.updateSolution(this.currentSolutionId, solutionData);
    } else {
      this.createSolution(solutionData);
    }
  }

  private createSolution(solutionData: SolutionRequest): void {
    this.solutionService.createSolution(solutionData)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response: any) => {
          this.closeLoading();
          this.handleSaveResponse(response, 'création');
        },
        error: (error: any) => {
          this.closeLoading();
          this.saving = false;
          this.showBackendError(error, 'Erreur lors de la création');
        }
      });
  }

  private updateSolution(publicId: string, solutionData: SolutionRequest): void {
    this.solutionService.updateSolution(publicId, solutionData)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response: any) => {
          this.closeLoading();
          this.handleSaveResponse(response, 'mise à jour');
        },
        error: (error: any) => {
          this.closeLoading();
          this.saving = false;
          this.showBackendError(error, 'Erreur lors de la mise à jour');
        }
      });
  }

  private handleSaveResponse(response: any, operation: string): void {
    if (response.code === 200 || response.code === 201) {
      this.showSuccess(`Solution ${operation === 'création' ? 'créée' : 'mise à jour'} avec succès`);
      this.loadAllSolutions();
      setTimeout(() => this.cancelForm(), 1500);
    } else {
      this.showBackendError(response, `Erreur lors de la ${operation}`);
    }
    this.saving = false;
  }

  cancelForm(): void {
    this.isEditing = false;
    this.currentSolutionId = null;
    this.solutionForm.reset();
  }

  // ==================== PAGINATION FRONT-END ====================

  get startIndex(): number {
    return this.totalElements > 0 ? this.currentPage * this.pageSize + 1 : 0;
  }

  get endIndex(): number {
    const end = (this.currentPage + 1) * this.pageSize;
    return Math.min(end, this.totalElements);
  }

  get paginatedSolutions(): Solution[] {
    const start = this.currentPage * this.pageSize;
    const end = start + this.pageSize;
    return this.solutions.slice(start, end);
  }

  get filteredSolutions(): Solution[] {
    return this.solutions;
  }

  goToPage(page: number | string): void {
    if (typeof page === 'number' && page >= 1 && page <= this.totalPages) {
      this.currentPage = page - 1;
    }
  }

  previousPage(): void {
    if (this.currentPage > 0) {
      this.currentPage--;
    }
  }

  nextPage(): void {
    if (this.currentPage < this.totalPages - 1) {
      this.currentPage++;
    }
  }

  onPageSizeChange(): void {
    this.currentPage = 0;
    this.totalPages = Math.ceil(this.totalElements / this.pageSize);
  }

  getPages(): (number | string)[] {
    const pages: (number | string)[] = [];
    const maxPagesToShow = 5;
    
    if (this.totalPages <= maxPagesToShow) {
      for (let i = 1; i <= this.totalPages; i++) {
        pages.push(i);
      }
    } else {
      const currentPageDisplay = this.currentPage + 1;
      
      if (currentPageDisplay <= 3) {
        for (let i = 1; i <= 4; i++) {
          pages.push(i);
        }
        pages.push('...');
        pages.push(this.totalPages);
      } else if (currentPageDisplay >= this.totalPages - 2) {
        pages.push(1);
        pages.push('...');
        for (let i = this.totalPages - 3; i <= this.totalPages; i++) {
          pages.push(i);
        }
      } else {
        pages.push(1);
        pages.push('...');
        pages.push(currentPageDisplay - 1);
        pages.push(currentPageDisplay);
        pages.push(currentPageDisplay + 1);
        pages.push('...');
        pages.push(this.totalPages);
      }
    }
    
    return pages;
  }

  // ==================== UTILITAIRES ====================

  private resetData(): void {
    this.allSolutions = [];
    this.solutions = [];
    this.totalElements = 0;
    this.totalPages = 0;
  }

  private markFormGroupTouched(formGroup: FormGroup) {
    Object.values(formGroup.controls).forEach(control => {
      control.markAsTouched();
      if (control instanceof FormGroup) {
        this.markFormGroupTouched(control);
      }
    });
  }

  formatDate(date: Date | string | undefined | null): string {
    if (!date) return 'N/A';
    try {
      const dateObj = new Date(date);
      if (isNaN(dateObj.getTime())) {
        return 'Date invalide';
      }
      return dateObj.toLocaleDateString('fr-FR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
      });
    } catch {
      return 'Date invalide';
    }
  }

  // ==================== MÉTHODES D'IMPRESSION ====================

  private logoPath = '/logo.jpeg';

  imprimerSolution(solution: Solution): void {
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      this.showValidationError('Veuillez autoriser les pop-ups pour l\'impression');
      return;
    }

    const htmlContent = this.genererContenuImpressionSolution(solution);
    
    printWindow.document.write(htmlContent);
    printWindow.document.close();
    printWindow.focus();
    
    printWindow.onload = () => {
      printWindow.print();
    };
  }

  imprimerToutesSolutions(): void {
    if (this.solutions.length === 0) {
      this.showValidationError('Aucune solution à imprimer');
      return;
    }

    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      this.showValidationError('Veuillez autoriser les pop-ups pour l\'impression');
      return;
    }

    const htmlContent = this.genererContenuImpressionTableau();
    
    printWindow.document.write(htmlContent);
    printWindow.document.close();
    printWindow.focus();
    
    printWindow.onload = () => {
      printWindow.print();
    };
  }

  private genererContenuImpressionSolution(solution: Solution): string {
    const dateCreation = this.formatDate(solution.createdAt);
    const dateModification = solution.updatedAt ? this.formatDate(solution.updatedAt) : 'Jamais';
    const publicId = solution.publicId || 'N/A';

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Impression - Détail Solution</title>
        <meta charset="UTF-8">
        <style>
          ${this.getStylesImpression()}
        </style>
      </head>
      <body>
        <div class="watermark">CAGECFI</div>
        
        <div class="print-container">
          <div class="print-header">
            <div class="header-with-logo">
              <img src="${this.logoPath}" alt="Logo Entreprise" class="company-logo" 
                   onerror="this.style.display='none'">
              <div class="company-info">
                <h2>CAGECFI</h2>
                <p>409 Rue KONFESS, quartier Tokoin • Tel: +228 22 26 84 61</p>
                <p>Email: cagecfi@cagecfi.com • Site: www.cagecfi.com</p>
              </div>
            </div>
            <hr class="header-separator">
            <h1>Fiche détaillée de la solution</h1>
            <p class="print-date">Imprimé le ${new Date().toLocaleDateString('fr-FR')} à ${new Date().toLocaleTimeString('fr-FR')}</p>
          </div>
          
          <div class="solution-detail-print">
            <div class="info-section">
              <h2>Informations générales</h2>
              <table class="detail-table">
                <tr>
                  <th>Nom de la solution</th>
                  <td>
                    <span class="solution-display">
                      <i class="fas fa-cogs solution-icon"></i>
                      ${solution.nom || 'Non spécifié'}
                    </span>
                   </span>
                 </span>
               </span>
                </span>
                  <th>ID Unique</th>
                  <td><code>${publicId}</code> </span>
                 </span>
               </span>
            </div>
            
            <div class="info-section">
              <h2>Informations système</h2>
              <table class="detail-table">
                <tr>
                  <th>Date de création</th>
                  <td>${dateCreation} </span>
                 </span>
                <tr>
                  <th>Dernière modification</th>
                  <td>${dateModification} </span>
                 </span>
               </span>
            </div>
            
            <div class="stats-section">
              <div class="stat-box stat-solution">
                <span class="stat-label">Solution</span>
                <span class="stat-value">${solution.nom || 'N/A'}</span>
              </div>
            </div>
            
            <div class="qr-section text-center mt-4">
              <div class="qr-placeholder">
                <i class="fas fa-cogs fa-3x text-muted"></i>
              </div>
              <p class="mt-2 small text-muted">Document officiel - ${solution.nom}</p>
            </div>
            
            <div class="signature-section">
              <div class="row">
                <div class="col-6">
                  <p class="mb-5">Fait à ____________________, le ________________</p>
                </div>
                <div class="col-6 text-end">
                  <p>Cachet et signature</p>
                  <div class="signature-placeholder"></div>
                </div>
              </div>
            </div>
          </div>
          
          <div class="print-footer">
            <div class="footer-left">
              <img src="${this.logoPath}" alt="Logo" class="footer-logo" onerror="this.style.display='none'">
              <span class="footer-text">Document officiel</span>
            </div>
            <div class="footer-center">
              <p>Généré le ${new Date().toLocaleDateString('fr-FR')} par le système de gestion</p>
            </div>
            <div class="footer-right">
              <p class="page-count">Page 1 / 1</p>
            </div>
          </div>
        </div>
      </body>
      </html>
    `;
  }

  private genererContenuImpressionTableau(): string {
    let tableRows = '';
    
    this.paginatedSolutions.forEach((solution, index) => {
      const dateCreation = this.formatDate(solution.createdAt);
      tableRows += `
        <tr>
          <td>${this.startIndex + index} </span>
          <td>
            <span class="solution-name">
              <i class="fas fa-cogs me-1"></i>
              ${solution.nom || '-'}
            </span>
           </span>
          <td>${dateCreation} </span>
         </span>
      `;
    });

    const totalSolutions = this.totalElements;

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Impression - Liste des Solutions</title>
        <meta charset="UTF-8">
        <style>
          ${this.getStylesImpression()}
        </style>
      </head>
      <body>
        <div class="watermark">CAGECFI</div>
        
        <div class="print-container">
          <div class="print-header">
            <div class="header-with-logo">
              <img src="${this.logoPath}" alt="Logo Entreprise" class="company-logo" 
                   onerror="this.style.display='none'">
              <div class="company-info">
                <h2>CAGECFI</h2>
                <p>409 Rue KONFESS, quartier Tokoin • Tel: +228 22 26 84 61</p>
                <p>Email: cagecfi@cagecfi.com • Site: www.cagecfi.com</p>
              </div>
            </div>
            <hr class="header-separator">
            <h1>Liste des solutions</h1>
            <p class="print-date">Imprimé le ${new Date().toLocaleDateString('fr-FR')} à ${new Date().toLocaleTimeString('fr-FR')}</p>
            <p class="print-summary">Total: ${totalSolutions} solution(s)</p>
          </div>
        
          <table class="print-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Nom de la solution</th>
                <th>Date création</th>
               </span>
            </thead>
            <tbody>
              ${tableRows}
            </tbody>
           </span>
          
          <div class="signature-section">
            <div class="row">
              <div class="col-6">
                <p class="mb-5">Fait à ____________________, le ________________</p>
              </div>
              <div class="col-6 text-end">
                <p>Cachet et signature</p>
                <div class="signature-placeholder"></div>
              </div>
            </div>
          </div>
          
          <div class="print-footer">
            <div class="footer-left">
              <img src="${this.logoPath}" alt="Logo" class="footer-logo" onerror="this.style.display='none'">
              <span class="footer-text">Document officiel</span>
            </div>
            <div class="footer-center">
              <p>Généré le ${new Date().toLocaleDateString('fr-FR')} par le système de gestion</p>
            </div>
            <div class="footer-right">
              <p class="page-count">Page 1 / 1</p>
            </div>
          </div>
        </div>
      </body>
      </html>
    `;
  }

  private getStylesImpression(): string {
    return `
      body {
        font-family: 'Arial', sans-serif;
        margin: 0;
        padding: 20px;
        color: #333;
        line-height: 1.5;
        background: white;
      }
      
      .print-container {
        max-width: 1200px;
        margin: 0 auto;
        position: relative;
      }
      
      .header-with-logo {
        display: flex;
        align-items: center;
        gap: 20px;
        margin-bottom: 20px;
        padding: 10px;
        background: linear-gradient(to right, #f8f9fa, #ffffff);
        border-radius: 8px;
        border: 1px solid #e9ecef;
      }
      
      .company-logo {
        max-height: 80px;
        max-width: 200px;
        object-fit: contain;
        border-right: 2px solid #007bff;
        padding-right: 20px;
      }
      
      .company-info {
        flex: 1;
        text-align: left;
      }
      
      .company-info h2 {
        margin: 0 0 5px 0;
        color: #333;
        font-size: 18px;
        font-weight: bold;
      }
      
      .company-info p {
        margin: 2px 0;
        color: #666;
        font-size: 11px;
      }
      
      .header-separator {
        border: none;
        height: 2px;
        background: linear-gradient(to right, transparent, #007bff, transparent);
        margin: 15px 0;
      }
      
      .print-header {
        text-align: center;
        margin-bottom: 30px;
        padding-bottom: 20px;
      }
      
      .print-header h1 {
        margin: 10px 0 5px;
        color: #007bff;
        font-size: 24px;
      }
      
      .print-date {
        margin: 5px 0 0;
        color: #666;
        font-size: 12px;
      }
      
      .print-summary {
        margin: 10px 0 0;
        font-weight: bold;
        color: #28a745;
        font-size: 16px;
      }
      
      .print-table {
        width: 100%;
        border-collapse: collapse;
        margin: 20px 0;
        font-size: 13px;
      }
      
      .print-table th {
        background-color: #007bff;
        color: white;
        padding: 10px;
        text-align: left;
        font-weight: bold;
        border: 1px solid #0056b3;
      }
      
      .print-table td {
        padding: 8px 10px;
        border: 1px solid #ddd;
      }
      
      .print-table tr:nth-child(even) {
        background-color: #f9f9f9;
      }
      
      .detail-table {
        width: 100%;
        border-collapse: collapse;
        margin: 15px 0;
      }
      
      .detail-table th {
        width: 200px;
        padding: 12px;
        background-color: #f5f5f5;
        border: 1px solid #ddd;
        text-align: left;
        font-weight: bold;
      }
      
      .detail-table td {
        padding: 12px;
        border: 1px solid #ddd;
      }
      
      .solution-display {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      
      .solution-icon {
        color: #007bff;
        font-size: 1.2em;
      }
      
      .solution-name {
        display: flex;
        align-items: center;
        gap: 5px;
      }
      
      .info-section {
        margin-bottom: 25px;
        page-break-inside: avoid;
      }
      
      .info-section h2 {
        font-size: 18px;
        color: #007bff;
        margin-bottom: 15px;
        padding-bottom: 5px;
        border-bottom: 2px solid #007bff;
      }
      
      .stats-section {
        display: flex;
        gap: 20px;
        margin-bottom: 30px;
      }
      
      .stat-box {
        flex: 1;
        padding: 20px;
        border-radius: 10px;
        text-align: center;
        color: white;
      }
      
      .stat-solution {
        background: linear-gradient(135deg, #17a2b8 0%, #117a8b 100%);
      }
      
      .stat-label {
        display: block;
        font-size: 14px;
        opacity: 0.9;
        margin-bottom: 5px;
      }
      
      .stat-value {
        display: block;
        font-size: 32px;
        font-weight: bold;
      }
      
      .watermark {
        position: fixed;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%) rotate(-45deg);
        opacity: 0.1;
        font-size: 80px;
        font-weight: bold;
        color: #666;
        z-index: 1000;
        pointer-events: none;
        white-space: nowrap;
      }
      
      .signature-section {
        margin-top: 40px;
        padding-top: 20px;
        border-top: 2px dashed #ccc;
      }
      
      .signature-placeholder {
        width: 200px;
        height: 50px;
        border-bottom: 2px solid #000;
        margin-left: auto;
      }
      
      .print-footer {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-top: 40px;
        padding-top: 10px;
        border-top: 2px solid #ddd;
      }
      
      .footer-left {
        display: flex;
        align-items: center;
        gap: 10px;
      }
      
      .footer-logo {
        max-height: 30px;
        max-width: 80px;
        object-fit: contain;
      }
      
      .footer-text {
        font-size: 10px;
        color: #666;
        font-style: italic;
      }
      
      .footer-center {
        font-size: 10px;
        color: #999;
      }
      
      .footer-right {
        font-size: 10px;
        color: #999;
      }
      
      .page-count {
        margin: 5px 0 0;
      }
      
      code {
        background-color: #f5f5f5;
        padding: 2px 4px;
        border-radius: 3px;
        font-family: monospace;
      }
      
      .row {
        display: flex;
        margin: 0 -15px;
      }
      
      .col-6 {
        flex: 0 0 50%;
        padding: 0 15px;
      }
      
      @media print {
        body {
          padding: 0;
        }
        
        .print-header h1 {
          color: black;
        }
        
        .print-table th {
          background-color: #f0f0f0 !important;
          color: black !important;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }
        
        .stat-box {
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }
        
        .detail-table th {
          background-color: #f0f0f0 !important;
        }
        
        .header-with-logo {
          background: none !important;
          border: 1px solid #ddd;
        }
      }
    `;
  }
}