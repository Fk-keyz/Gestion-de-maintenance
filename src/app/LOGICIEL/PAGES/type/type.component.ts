import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormsModule } from '@angular/forms';
import { Subject } from 'rxjs';
import { takeUntil, debounceTime, distinctUntilChanged } from 'rxjs/operators';
import Swal from 'sweetalert2';
import { 
  TypePrestation, 
  CategoriePrestation,
  PaginatedApiResponse 
} from '../../Model/type';
import { TypeService } from '../../Service/type.service';

@Component({
  selector: 'app-type',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, FormsModule],
  templateUrl: './type.component.html',
  styleUrls: ['./type.component.css']
})
export class TypeComponent implements OnInit, OnDestroy {
  // Données
  allTypePrestations: TypePrestation[] = [];
  typePrestations: TypePrestation[] = [];
  categories: CategoriePrestation[] = [];
  
  // États
  isLoading: boolean = false;
  isLoadingCategories: boolean = false;
  
  // Affichage
  showAddForm: boolean = false;
  showEditForm: boolean = false;
  searchTerm: string = '';
  
  // Édition
  editTypePrestation: TypePrestation = {
    publicId: '',
    libelle: '',
    categoriePrestation: undefined
  };
  
  selectedEditCategoryId: string = '';
  
  // Nouveau type
  newTypePrestation = {
    libelle: '',
    categoriePublicId: '',
    status: 'DISPONIBLE'
  };
  
  // Pagination
  currentPage: number = 0;
  pageSize: number = 10;
  pageSizeOptions: number[] = [5, 10, 20, 50];
  totalElements: number = 0;
  totalPages: number = 0;
  
  // Gestion des abonnements
  private destroy$ = new Subject<void>();
  private searchSubject = new Subject<string>();

  constructor(private typeService: TypeService) { }

  ngOnInit(): void {
    this.loadAllTypePrestations();
    this.loadCategories();
    
    this.searchSubject.pipe(
      debounceTime(500),
      distinctUntilChanged(),
      takeUntil(this.destroy$)
    ).subscribe(searchTerm => {
      this.performFrontEndSearch(searchTerm);
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // ==================== MÉTHODES SWEETALERT ====================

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

  private showBackendError(error: any, defaultMessage: string = 'Une erreur est survenue'): void {
    console.error('Erreur reçue:', error);
    
    let errorMessage = error.message || error.error?.message || error.error?.description || defaultMessage;
    let errorDetails = error.details || error.error?.details || '';
    let statusCode = error.status || error.error?.statusCode || '';
    
    errorMessage = errorMessage.replace(/^["']|["']$/g, '');
    
    let htmlContent = `
      <div style="text-align: left;">
        <div class="alert alert-danger mb-3" style="background-color: #f8d7da; border-left: 4px solid #dc3545; padding: 12px; border-radius: 5px;">
          <i class="fas fa-exclamation-circle me-2" style="color: #721c24;"></i>
          <strong style="color: #721c24;">${this.escapeHtml(errorMessage)}</strong>
        </div>
    `;
    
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

  private showConfirmDelete(libelle: string): Promise<boolean> {
    return Swal.fire({
      title: 'Confirmation de suppression',
      html: `
        <div class="text-center">
          <i class="fas fa-trash-alt" style="font-size: 48px; color: #dc3545; margin-bottom: 15px;"></i>
          <p>Êtes-vous sûr de vouloir supprimer le type :</p>
          <p><strong>"${this.escapeHtml(libelle)}"</strong></p>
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

  private showLoading(message: string = 'Chargement en cours...'): void {
    Swal.fire({
      title: message,
      allowOutsideClick: false,
      didOpen: () => {
        Swal.showLoading();
      }
    });
  }

  private closeLoading(): void {
    Swal.close();
  }

  private showInfo(message: string, title: string = 'Information'): void {
    Swal.fire({
      icon: 'info',
      title: title,
      text: message,
      confirmButtonText: 'OK',
      confirmButtonColor: '#3085d6'
    });
  }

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

  loadAllTypePrestations(): void {
    this.isLoading = true;
    
    this.typeService.getAllTypePrestations()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response: any) => {
          this.isLoading = false;
          console.log('📊 Données reçues:', response);
          
          if (response.code === 200 && response.data) {
            if (Array.isArray(response.data)) {
              this.allTypePrestations = response.data;
            } else if (response.data.content && Array.isArray(response.data.content)) {
              this.allTypePrestations = response.data.content;
            } else {
              this.allTypePrestations = [];
            }
            
            this.performFrontEndSearch(this.searchTerm);
          } else {
            this.showBackendError(response, 'Erreur lors du chargement');
            this.resetData();
          }
        },
        error: (error: any) => {
          this.isLoading = false;
          console.error('❌ Erreur chargement:', error);
          this.showBackendError(error, 'Erreur lors du chargement');
          this.resetData();
        }
      });
  }

  loadTypePrestations(): void {
    this.loadAllTypePrestations();
  }

  loadCategories(): void {
    this.isLoadingCategories = true;
    this.typeService.getCategories()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response) => {
          this.isLoadingCategories = false;
          if (response.code === 200 && response.data) {
            this.categories = response.data.filter(cat => cat.status !== 'SUPPRIMER');
            console.log('✅ Catégories chargées:', this.categories.length);
          }
        },
        error: (error) => {
          this.isLoadingCategories = false;
          console.error('Erreur lors du chargement des catégories:', error);
          this.showBackendError(error, 'Erreur lors du chargement des catégories');
        }
      });
  }

  // ==================== RECHERCHE FRONT-END ====================

  onSearchInput(): void {
    this.searchSubject.next(this.searchTerm);
  }

  private performFrontEndSearch(searchTerm: string): void {
    if (!searchTerm || searchTerm.trim() === '') {
      this.typePrestations = [...this.allTypePrestations];
      this.totalElements = this.allTypePrestations.length;
      this.totalPages = Math.ceil(this.totalElements / this.pageSize);
      this.currentPage = 0;
      return;
    }

    const searchLower = searchTerm.toLowerCase().trim();
    const filteredTypes = this.allTypePrestations.filter(type => 
      type.libelle?.toLowerCase().includes(searchLower) ||
      type.categoriePrestation?.libelle?.toLowerCase().includes(searchLower)
    );

    this.typePrestations = filteredTypes;
    this.totalElements = filteredTypes.length;
    this.totalPages = Math.ceil(this.totalElements / this.pageSize);
    
    if (this.currentPage >= this.totalPages && this.totalPages > 0) {
      this.currentPage = 0;
    }
    
    if (filteredTypes.length === 0 && searchTerm.trim() !== '') {
      this.showInfo(`Aucun type de prestation trouvé pour "${searchTerm}"`, 'Recherche');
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
    this.loadAllTypePrestations();
  }

  // ==================== CRUD OPERATIONS ====================

  addTypePrestation(): void {
    console.log('➕ Ajout type:', this.newTypePrestation);
    
    if (!this.newTypePrestation.libelle.trim()) {
      this.showValidationError('Le libellé du type de prestation est requis');
      return;
    }

    this.showLoading('Création en cours...');

    const typeData = {
      libelle: this.newTypePrestation.libelle.trim(),
      categoriePrestation: this.newTypePrestation.categoriePublicId ? 
        { publicId: this.newTypePrestation.categoriePublicId } : undefined,
      status: this.newTypePrestation.status
    };

    this.typeService.createTypePrestation(typeData)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response: any) => {
          this.closeLoading();
          console.log('✅ Type ajouté:', response);
          this.handleSaveResponse(response, 'ajouté');
        },
        error: (error: any) => {
          this.closeLoading();
          this.showBackendError(error, 'Erreur lors de l\'ajout');
        }
      });
  }

  prepareEdit(typePrestation: TypePrestation): void {
    console.log('✏️ Préparation édition:', typePrestation);
    
    this.editTypePrestation = { 
      ...typePrestation,
      categoriePrestation: typePrestation.categoriePrestation 
        ? { ...typePrestation.categoriePrestation }
        : undefined
    };
    
    this.selectedEditCategoryId = typePrestation.categoriePrestation?.publicId || '';
    this.showEditForm = true;
    this.showAddForm = false;
  }

  updateTypePrestation(): void {
    console.log('🔄 Mise à jour type:', this.editTypePrestation);
    
    if (!this.editTypePrestation.libelle.trim()) {
      this.showValidationError('Le libellé du type de prestation est requis');
      return;
    }

    this.showLoading('Mise à jour en cours...');

    const updateData: Partial<TypePrestation> = {
      libelle: this.editTypePrestation.libelle.trim(),
      categoriePrestation: this.editTypePrestation.categoriePrestation,
      status: this.editTypePrestation.status || 'DISPONIBLE'
    };

    this.typeService.updateTypePrestation(
      this.editTypePrestation.publicId,
      updateData
    ).pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response: any) => {
          this.closeLoading();
          this.handleSaveResponse(response, 'mis à jour');
        },
        error: (error: any) => {
          this.closeLoading();
          this.showBackendError(error, 'Erreur lors de la mise à jour');
        }
      });
  }

  async deleteTypePrestation(publicId: string, libelle: string): Promise<void> {
    const confirmed = await this.showConfirmDelete(libelle);
    
    if (confirmed) {
      this.showLoading('Suppression en cours...');

      this.typeService.deleteTypePrestation(publicId)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (response: any) => {
            this.closeLoading();
            if (response.code === 200) {
              this.showSuccess('Type de prestation supprimé avec succès');
              this.loadAllTypePrestations();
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

  onEditCategoryChange(publicId: string): void {
    this.selectedEditCategoryId = publicId;
    
    if (publicId) {
      const selectedCategory = this.categories.find(cat => cat.publicId === publicId);
      if (selectedCategory) {
        this.editTypePrestation.categoriePrestation = { 
          publicId: selectedCategory.publicId,
          libelle: selectedCategory.libelle,
          status: selectedCategory.status
        };
      } else {
        this.editTypePrestation.categoriePrestation = undefined;
      }
    } else {
      this.editTypePrestation.categoriePrestation = undefined;
    }
  }

  private handleSaveResponse(response: any, operation: string): void {
    if (response.code === 200 || response.code === 201) {
      this.showSuccess(`Type de prestation ${operation} avec succès`);
      this.resetNewTypeForm();
      this.loadAllTypePrestations();
      
      setTimeout(() => {
        this.cancelAdd();
        this.cancelEdit();
      }, 1500);
    } else {
      this.showBackendError(response, `Erreur lors de l'${operation}`);
    }
  }

  private resetNewTypeForm(): void {
    this.newTypePrestation = {
      libelle: '',
      categoriePublicId: '',
      status: 'DISPONIBLE'
    };
  }

  // ==================== GESTION DES FORMULAIRES ====================

  toggleAddForm(): void {
    this.showAddForm = !this.showAddForm;
    if (this.showAddForm) {
      this.showEditForm = false;
      this.resetNewTypeForm();
    }
  }

  cancelAdd(): void {
    this.resetNewTypeForm();
    this.showAddForm = false;
  }

  cancelEdit(): void {
    this.editTypePrestation = {
      publicId: '',
      libelle: '',
      categoriePrestation: undefined
    };
    this.selectedEditCategoryId = '';
    this.showEditForm = false;
  }

  // ==================== PAGINATION ====================

  get startIndex(): number {
    return this.totalElements > 0 ? this.currentPage * this.pageSize + 1 : 0;
  }

  get endIndex(): number {
    const end = (this.currentPage + 1) * this.pageSize;
    return Math.min(end, this.totalElements);
  }

  get paginatedTypePrestations(): TypePrestation[] {
    const start = this.currentPage * this.pageSize;
    const end = start + this.pageSize;
    return this.typePrestations.slice(start, end);
  }

  goToPage(page: number): void {
    if (page >= 1 && page <= this.totalPages) {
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

  getPages(): number[] {
    const pages: number[] = [];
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
        if (this.totalPages > 4) {
          pages.push(this.totalPages);
        }
      } else if (currentPageDisplay >= this.totalPages - 2) {
        pages.push(1);
        for (let i = this.totalPages - 3; i <= this.totalPages; i++) {
          pages.push(i);
        }
      } else {
        pages.push(1);
        pages.push(currentPageDisplay - 1);
        pages.push(currentPageDisplay);
        pages.push(currentPageDisplay + 1);
        pages.push(this.totalPages);
      }
    }
    
    return pages;
  }

  // ==================== UTILITAIRES ====================

  private resetData(): void {
    this.allTypePrestations = [];
    this.typePrestations = [];
    this.totalElements = 0;
    this.totalPages = 0;
  }

  // ==================== MÉTHODES POUR LE TEMPLATE ====================

  getActiveCount(): number {
    return this.allTypePrestations.filter(t => t.status === 'DISPONIBLE').length;
  }

  getDeletedCount(): number {
    return this.allTypePrestations.filter(t => t.status === 'SUPPRIMER').length;
  }

  getTotalCount(): number {
    return this.allTypePrestations.length;
  }

  formatDateTime(dateString?: Date | string): string {
    if (!dateString) return 'N/A';
    const date = new Date(dateString);
    return isNaN(date.getTime()) ? 'Date invalide' : 
      date.toLocaleDateString('fr-FR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
  }

  formatDateShort(dateString?: Date | string): string {
    if (!dateString) return 'N/A';
    const date = new Date(dateString);
    return isNaN(date.getTime()) ? 'Date invalide' : 
      date.toLocaleDateString('fr-FR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
      });
  }

  getStatusClass(status?: string): string {
    if (!status) return 'status-badge inconnu';
    const statusMap: {[key: string]: string} = {
      'DISPONIBLE': 'status-badge disponible',
      'SUPPRIMER': 'status-badge supprime',
      'MODIFIER': 'status-badge modifie'
    };
    return statusMap[status] || 'status-badge inconnu';
  }

  getStatusLabel(status?: string): string {
    if (status === 'DISPONIBLE') return 'Disponible';
    if (status === 'SUPPRIMER') return 'Supprimé';
    if (status === 'MODIFIER') return 'Modifié';
    return status || 'N/A';
  }

  isStatusDeleted(status?: string): boolean {
    return status === 'SUPPRIMER';
  }

  getCategorieName(categorie?: CategoriePrestation): string {
    return categorie?.libelle || 'Non catégorisé';
  }

  // ==================== MÉTHODES D'IMPRESSION ====================

  private logoPath = '/logo.jpeg';

  imprimerType(typePrestation: TypePrestation): void {
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      this.showValidationError('Veuillez autoriser les pop-ups pour l\'impression');
      return;
    }

    const htmlContent = this.genererContenuImpressionType(typePrestation);
    
    printWindow.document.write(htmlContent);
    printWindow.document.close();
    printWindow.focus();
    
    printWindow.onload = () => {
      printWindow.print();
    };
  }

  imprimerTousTypes(): void {
    if (this.typePrestations.length === 0) {
      this.showValidationError('Aucun type de prestation à imprimer');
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

  private genererContenuImpressionType(typePrestation: TypePrestation): string {
    const dateCreation = this.formatDateTime(typePrestation.createdAt);
    const dateModification = typePrestation.updatedAt ? this.formatDateTime(typePrestation.updatedAt) : 'Jamais';
    const categorieNom = typePrestation.categoriePrestation?.libelle || 'Non catégorisé';
    const statusLabel = this.getStatusLabel(typePrestation.status);
    const statusClass = this.getStatusClass(typePrestation.status);

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Impression - Détail Type de Prestation</title>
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
            <h1>Fiche détaillée du type de prestation</h1>
            <p class="print-date">Imprimé le ${new Date().toLocaleDateString('fr-FR')} à ${new Date().toLocaleTimeString('fr-FR')}</p>
          </div>
          
          <div class="type-detail-print">
            <div class="info-section">
              <h2>Informations générales</h2>
              <table class="detail-table">
                <tr>
                  <th>Libellé</th>
                  <td>
                    <span class="type-display">
                      <i class="fas fa-tag type-icon"></i>
                      ${typePrestation.libelle || 'Non spécifié'}
                    </span>
                   </span>
                 </span>
                <tr>
                  <th>Catégorie</th>
                  <td>
                    <span class="badge badge-categorie">
                      <i class="fas fa-folder me-1"></i>
                      ${categorieNom}
                    </span>
                   </span>
                 </span>
                <tr>
                  <th>Statut</th>
                  <td>
                    <span class="badge ${statusClass}">
                      ${statusLabel}
                    </span>
                   </span>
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
              <div class="stat-box stat-type">
                <span class="stat-label">Type</span>
                <span class="stat-value">${typePrestation.libelle || 'N/A'}</span>
              </div>
              <div class="stat-box stat-categorie">
                <span class="stat-label">Catégorie</span>
                <span class="stat-value">${categorieNom}</span>
              </div>
            </div>
            
            <div class="qr-section text-center mt-4">
              <div class="qr-placeholder">
                <i class="fas fa-tags fa-3x text-muted"></i>
              </div>
              <p class="mt-2 small text-muted">Document officiel - ${typePrestation.libelle}</p>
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
    
    this.paginatedTypePrestations.forEach((type, index) => {
      const categorieNom = type.categoriePrestation?.libelle || 'Non catégorisé';
      const statusLabel = this.getStatusLabel(type.status);
      const statusClass = this.getStatusClass(type.status);
      const dateCreation = this.formatDateShort(type.createdAt);
      
      tableRows += `
        <tr class="${type.status === 'SUPPRIMER' ? 'deleted-row' : ''}">
          <td>${this.startIndex + index} </span>
          <td>
            <span class="type-name">
              <i class="fas fa-tag me-1"></i>
              ${type.libelle || '-'}
            </span>
           </span>
          <td>
            <span class="badge badge-categorie">
              <i class="fas fa-folder me-1"></i>
              ${categorieNom}
            </span>
           </span>
          <td>${dateCreation} </span>
          <td>
            <span class="badge ${statusClass}">
              ${statusLabel}
            </span>
           </span>
         </span>
      `;
    });

    const totalTypes = this.totalElements;
    const actifs = this.getActiveCount();
    const supprimes = this.getDeletedCount();

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Impression - Liste des Types de Prestation</title>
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
            <h1>Liste des types de prestation</h1>
            <p class="print-date">Imprimé le ${new Date().toLocaleDateString('fr-FR')} à ${new Date().toLocaleTimeString('fr-FR')}</p>
            <p class="print-summary">Total: ${totalTypes} type(s) (${actifs} actifs, ${supprimes} supprimés)</p>
          </div>
          
          <table class="print-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Libellé</th>
                <th>Catégorie</th>
                <th>Date création</th>
                <th>Statut</th>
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
        font-size: 12px;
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
      
      .deleted-row {
        background-color: #fff3f3;
        color: #666;
      }
      
      .badge {
        display: inline-block;
        padding: 3px 8px;
        border-radius: 4px;
        font-size: 11px;
        font-weight: normal;
      }
      
      .badge-actif, .status-badge.disponible {
        background-color: #28a745;
        color: white;
      }
      
      .badge-supprime, .status-badge.supprime {
        background-color: #dc3545;
        color: white;
      }
      
      .badge-modifie, .status-badge.modifie {
        background-color: #ffc107;
        color: #333;
      }
      
      .badge-categorie {
        background-color: #17a2b8;
        color: white;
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
      
      .type-display {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      
      .type-icon {
        color: #007bff;
        font-size: 1.2em;
      }
      
      .type-name {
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
        padding: 15px;
        border-radius: 8px;
        text-align: center;
        color: white;
      }
      
      .stat-total {
        background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      }
      
      .stat-actif {
        background: linear-gradient(135deg, #28a745 0%, #1e7e34 100%);
      }
      
      .stat-supprime {
        background: linear-gradient(135deg, #dc3545 0%, #bd2130 100%);
      }
      
      .stat-type {
        background: linear-gradient(135deg, #17a2b8 0%, #117a8b 100%);
      }
      
      .stat-categorie {
        background: linear-gradient(135deg, #ffc107 0%, #d39e00 100%);
      }
      
      .stat-label {
        display: block;
        font-size: 12px;
        opacity: 0.9;
        margin-bottom: 5px;
      }
      
      .stat-value {
        display: block;
        font-size: 24px;
        font-weight: bold;
      }
      
      .qr-section {
        padding: 20px;
        background-color: #f9f9f9;
        border-radius: 10px;
        text-align: center;
      }
      
      .qr-placeholder {
        width: 100px;
        height: 100px;
        background-color: #eee;
        margin: 0 auto;
        border-radius: 10px;
        display: flex;
        align-items: center;
        justify-content: center;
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
        
        .badge, .stat-box, .watermark {
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }
        
        .detail-table th {
          background-color: #f0f0f0 !important;
        }
        
        .deleted-row {
          background-color: #ffeeee !important;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }
        
        .header-with-logo {
          background: none !important;
          border: 1px solid #ddd;
        }
      }
    `;
  }
}