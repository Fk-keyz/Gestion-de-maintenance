import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormGroup, FormBuilder, Validators, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { Subject } from 'rxjs';
import { takeUntil, debounceTime, distinctUntilChanged } from 'rxjs/operators';
import Swal from 'sweetalert2';
import { VilleService } from '../../Service/ville.service';
import { Ville, VilleStatus, VilleRequest } from '../../Model/ville';
import { PaginatedApiResponse } from '../../rapport.service';

@Component({
  selector: 'app-ville',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, FormsModule],
  templateUrl: './ville.component.html',
  styleUrls: ['./ville.component.css']
})
export class VilleComponent implements OnInit, OnDestroy {
  // Données
  villes: Ville[] = [];
  
  // États
  isEditing = false;
  loading = false;
  saving = false;
  loadingPays = false;
  
  // Sélection et recherche
  currentVilleId: string | null = null;
  searchTerm = '';
  
  // Pagination
  currentPage = 0;
  pageSize = 10;
  pageSizeOptions = [5, 10, 20, 50];
  totalElements = 0;
  totalPages = 0;
  
  // Options de statut
  statusOptions = [
    { value: VilleStatus.DISPONIBLE, label: 'Disponible' },
    { value: VilleStatus.MODIFIER, label: 'Modifier' },
    { value: VilleStatus.SUPPRIMER, label: 'Supprimer' }
  ];
  
  // Liste des pays pour le select
  paysOptions: Array<{value: string, label: string}> = [];
  
  // Gestion des abonnements
  private destroy$ = new Subject<void>();
  private searchSubject = new Subject<string>();
  
  // Formulaire
  villeForm: FormGroup;

  constructor(
    private fb: FormBuilder,
    private villeService: VilleService
  ) {
    console.log('🏙️ VilleComponent initialisé');
    this.villeForm = this.fb.group({
      libelle: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
      paysPublicId: ['', [Validators.required]],
      status: [VilleStatus.DISPONIBLE, [Validators.required]]
    });
  }

  ngOnInit(): void {
    console.log('🔧 ngOnInit démarré');
    
    this.loadVilles();
    this.loadPays();
    
    this.searchSubject.pipe(
      debounceTime(500),
      distinctUntilChanged(),
      takeUntil(this.destroy$)
    ).subscribe(searchTerm => {
      console.log('🔍 Recherche déclenchée:', searchTerm);
      this.performSearch(searchTerm);
    });
    
    this.villeService.loadingState$
      .pipe(takeUntil(this.destroy$))
      .subscribe(loading => {
        console.log('🔄 État de chargement villes:', loading);
        this.loading = loading;
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  get f() {
    return this.villeForm.controls;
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
          <p>Êtes-vous sûr de vouloir supprimer la ville :</p>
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

  loadVilles(): void {
    console.log('📥 Chargement villes - page:', this.currentPage, 'taille:', this.pageSize);
    
    this.villeService.getVillesPaginated(this.currentPage, this.pageSize)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response: PaginatedApiResponse<Ville>) => {
          this.handlePaginationResponse(response);
        },
        error: (error: any) => {
          console.error('❌ Erreur chargement villes:', error);
          this.showBackendError(error, 'Erreur lors du chargement des villes');
          this.resetData();
        }
      });
  }

  private handlePaginationResponse(response: PaginatedApiResponse<Ville>): void {
    console.log('📊 Traitement réponse:', response);
    
    if (response.code === 200 && response.data) {
      this.villes = response.data.content || [];
      this.totalElements = response.data.totalElements || 0;
      this.totalPages = response.data.totalPages || 0;
      this.currentPage = response.data.number || 0;
      this.pageSize = response.data.size || 10;
      
      console.log('✅ Données traitées:', {
        villesCount: this.villes.length,
        totalElements: this.totalElements,
        totalPages: this.totalPages,
        currentPage: this.currentPage + 1,
        pageSize: this.pageSize
      });
    } else {
      console.warn('⚠️ Réponse invalide:', response);
      this.showBackendError(response, 'Format de données invalide');
      this.resetData();
    }
  }

  loadPays(): void {
    console.log('🌍 Début chargement pays');
    this.loadingPays = true;
    
    this.villeService.getPaysForSelect()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (paysOptions) => {
          this.paysOptions = paysOptions;
          console.log('🌍 Pays chargés pour select:', {
            count: this.paysOptions.length,
            pays: this.paysOptions
          });
          this.loadingPays = false;
        },
        error: (error: any) => {
          console.error('❌ Erreur chargement pays:', error);
          this.showBackendError(error, 'Erreur lors du chargement des pays');
          this.paysOptions = [
            { value: 'FR', label: 'France' },
            { value: 'MA', label: 'Maroc' },
            { value: 'DZ', label: 'Algérie' },
            { value: 'TN', label: 'Tunisie' },
            { value: 'SN', label: 'Sénégal' }
          ];
          this.loadingPays = false;
        }
      });
  }

  // ==================== UTILITAIRES ====================

  getPaysLabel(ville: Ville): string {
    if (ville.pays && ville.pays.libelle) {
      return ville.pays.libelle;
    }
    return 'Non spécifié';
  }

  getPaysPublicId(ville: Ville): string | undefined {
    return ville.pays?.publicId;
  }

  // ==================== RECHERCHE ====================

  onSearchInput(): void {
    console.log('🔍 Input recherche:', this.searchTerm);
    this.searchSubject.next(this.searchTerm);
  }

  private performSearch(searchTerm: string): void {
    console.log('🔍 Exécution recherche:', searchTerm);
    
    if (searchTerm.trim()) {
      this.villeService.searchVillesPaginated(searchTerm, this.currentPage, this.pageSize)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (response: PaginatedApiResponse<Ville>) => {
            this.handlePaginationResponse(response);
          },
          error: (error: any) => {
            console.error('❌ Erreur recherche:', error);
            this.showBackendError(error, 'Erreur lors de la recherche');
          }
        });
    } else {
      console.log('🔍 Recherche vide, rechargement villes');
      this.loadVilles();
    }
  }

  clearSearch(): void {
    console.log('🧹 Effacement recherche');
    this.searchTerm = '';
    this.currentPage = 0;
    this.loadVilles();
  }

  refreshList(): void {
    console.log('🔄 Rafraîchissement liste');
    this.currentPage = 0;
    this.searchTerm = '';
    this.loadVilles();
  }

  // ==================== CRUD OPERATIONS ====================

  editVille(ville: Ville): void {
    console.log('✏️ Édition ville:', ville.libelle);
    this.isEditing = true;
    this.currentVilleId = ville.publicId;
    
    this.villeForm.patchValue({
      libelle: ville.libelle,
      paysPublicId: this.getPaysPublicId(ville) || '',
      status: ville.status
    });
    
    this.villeForm.markAsUntouched();
  }

  async deleteVille(publicId: string, libelle: string): Promise<void> {
    const confirmed = await this.showConfirmDelete(libelle);
    
    if (confirmed) {
      this.showLoading('Suppression en cours...');

      this.villeService.deleteVille(publicId)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (response: any) => {
            this.closeLoading();
            console.log('✅ Réponse suppression:', response);
            if (response.code === 200) {
              this.showSuccess('Ville supprimée avec succès');
              this.refreshCurrentPage();
            } else {
              this.showBackendError(response, 'Erreur lors de la suppression');
            }
          },
          error: (error: any) => {
            this.closeLoading();
            console.error('❌ Erreur suppression:', error);
            this.showBackendError(error, 'Erreur lors de la suppression');
          }
        });
    }
  }

  saveVille(): void {
    console.log('💾 Sauvegarde ville');
    
    if (this.villeForm.invalid || this.villeForm.get('libelle')?.value.trim() === '') {
      console.log('❌ Formulaire invalide');
      this.markFormGroupTouched(this.villeForm);
      this.showValidationError('Veuillez remplir correctement tous les champs obligatoires');
      return;
    }

    const selectedPaysId = this.villeForm.get('paysPublicId')?.value;
    if (!selectedPaysId || selectedPaysId.trim() === '') {
      this.showValidationError('Veuillez sélectionner un pays');
      return;
    }

    this.saving = true;
    this.showLoading(this.isEditing ? 'Mise à jour en cours...' : 'Création en cours...');

    const villeData: VilleRequest = {
      libelle: this.villeForm.get('libelle')?.value?.trim(),
      paysPublicId: selectedPaysId,
      status: this.villeForm.get('status')?.value
    };
    
    console.log('📤 Données à envoyer:', villeData);
    
    if (this.isEditing && this.currentVilleId) {
      this.updateVille(this.currentVilleId, villeData);
    } else {
      this.createVille(villeData);
    }
  }

  private createVille(villeData: VilleRequest): void {
    console.log('➕ Création nouvelle ville');
    
    this.villeService.createVille(villeData)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response: any) => {
          this.closeLoading();
          this.handleSaveResponse(response, 'créée');
          this.saving = false;
        },
        error: (error: any) => {
          this.closeLoading();
          console.error('❌ Erreur création:', error);
          this.showBackendError(error, 'Erreur lors de la création');
          this.saving = false;
        }
      });
  }

  private updateVille(publicId: string, villeData: VilleRequest): void {
    console.log('🔄 Mise à jour ville ID:', publicId);
    
    this.villeService.updateVille(publicId, villeData)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response: any) => {
          this.closeLoading();
          this.handleSaveResponse(response, 'mise à jour');
          this.saving = false;
        },
        error: (error: any) => {
          this.closeLoading();
          console.error('❌ Erreur mise à jour:', error);
          this.showBackendError(error, 'Erreur lors de la mise à jour');
          this.saving = false;
        }
      });
  }

  private handleSaveResponse(response: any, operation: string): void {
    console.log('📝 Traitement réponse:', response);
    
    if (response.code === 200 || response.code === 201) {
      this.showSuccess(`Ville ${operation} avec succès`);
      this.refreshCurrentPage();
      setTimeout(() => {
        this.cancelForm();
      }, 1500);
    } else {
      this.showBackendError(response, `Erreur lors de la ${operation}`);
    }
  }

  cancelForm(): void {
    console.log('❌ Annulation formulaire');
    this.isEditing = false;
    this.currentVilleId = null;
    this.villeForm.reset({
      libelle: '',
      paysPublicId: '',
      status: VilleStatus.DISPONIBLE
    });
  }

  // ==================== UTILITAIRES ====================

  getStatusLabel(status: string): string {
    const option = this.statusOptions.find(opt => opt.value === status);
    return option ? option.label : status;
  }

  getStatusColor(status: string): string {
    switch (status) {
      case VilleStatus.DISPONIBLE:
        return 'success';
      case VilleStatus.MODIFIER:
        return 'warning';
      case VilleStatus.SUPPRIMER:
        return 'danger';
      default:
        return 'secondary';
    }
  }

  getStatusIcon(status: string): string {
    switch (status) {
      case VilleStatus.DISPONIBLE:
        return 'fa-check-circle';
      case VilleStatus.MODIFIER:
        return 'fa-edit';
      case VilleStatus.SUPPRIMER:
        return 'fa-trash';
      default:
        return 'fa-question-circle';
    }
  }

  get startIndex(): number {
    return this.totalElements > 0 ? this.currentPage * this.pageSize + 1 : 0;
  }

  get endIndex(): number {
    const end = (this.currentPage + 1) * this.pageSize;
    return Math.min(end, this.totalElements);
  }

  get paginatedVilles(): Ville[] {
    return this.villes;
  }

  goToPage(page: number | string): void {
    if (typeof page === 'number' && page >= 1 && page <= this.totalPages) {
      this.currentPage = page - 1;
      this.refreshCurrentPage();
    }
  }

  previousPage(): void {
    if (this.currentPage > 0) {
      this.currentPage--;
      this.refreshCurrentPage();
    }
  }

  nextPage(): void {
    if (this.currentPage < this.totalPages - 1) {
      this.currentPage++;
      this.refreshCurrentPage();
    }
  }

  onPageSizeChange(): void {
    this.currentPage = 0;
    this.refreshCurrentPage();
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

  private refreshCurrentPage(): void {
    if (this.searchTerm.trim()) {
      this.performSearch(this.searchTerm);
    } else {
      this.loadVilles();
    }
  }

  private resetData(): void {
    this.villes = [];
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

  getPublicIdDisplay(publicId: string): string {
    if (!publicId) return 'N/A';
    return publicId.length <= 8 ? publicId : publicId.substring(0, 8) + '...';
  }

  formatDate(dateString?: Date | string): string {
    if (!dateString) return 'N/A';
    
    try {
      const date = new Date(dateString);
      if (isNaN(date.getTime())) {
        return 'Date invalide';
      }
      
      return date.toLocaleDateString('fr-FR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return 'Date invalide';
    }
  }

  formatDateShort(dateString?: Date | string): string {
    if (!dateString) return 'N/A';
    try {
      const date = new Date(dateString);
      if (isNaN(date.getTime())) {
        return 'Date invalide';
      }
      return date.toLocaleDateString('fr-FR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
      });
    } catch {
      return 'Date invalide';
    }
  }

  getTotalCount(): number {
    return this.totalElements;
  }

  getUniquePaysCount(): number {
    const uniquePays = [...new Set(this.villes
      .map(v => v.pays?.publicId)
      .filter(Boolean))];
    return uniquePays.length;
  }

  testConnection(): void {
    console.log('🔌 Test connexion service...');
    
    this.villeService.testConnection().subscribe({
      next: (response) => {
        console.log('✅ VilleService OK:', response);
        this.showSuccess('Connexion au service réussie');
      },
      error: (error) => {
        console.error('❌ VilleService erreur:', error);
        this.showBackendError(error, 'Erreur de connexion au service');
      }
    });
  }

  // ==================== MÉTHODES D'IMPRESSION ====================

  private logoPath = '/logo.jpeg';

  imprimerVille(ville: Ville): void {
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      this.showValidationError('Veuillez autoriser les pop-ups pour l\'impression');
      return;
    }

    const htmlContent = this.genererContenuImpressionVille(ville);
    
    printWindow.document.write(htmlContent);
    printWindow.document.close();
    printWindow.focus();
    
    printWindow.onload = () => {
      printWindow.print();
    };
  }

  imprimerToutesVilles(): void {
    if (this.villes.length === 0) {
      this.showValidationError('Aucune ville à imprimer');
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

  private genererContenuImpressionVille(ville: Ville): string {
    const dateCreation = this.formatDate(ville.createdAt);
    const dateModification = ville.updatedAt ? this.formatDate(ville.updatedAt) : 'Jamais';
    const publicId = ville.publicId || 'N/A';
    const paysLabel = this.getPaysLabel(ville);
    const statusLabel = this.getStatusLabel(ville.status);
    const statusColor = this.getStatusColor(ville.status);
    const statusIcon = this.getStatusIcon(ville.status);

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Impression - Détail Ville</title>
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
            <h1>Fiche détaillée de la ville</h1>
            <p class="print-date">Imprimé le ${new Date().toLocaleDateString('fr-FR')} à ${new Date().toLocaleTimeString('fr-FR')}</p>
          </div>
          
          <div class="ville-detail-print">
            <div class="info-section">
              <h2>Informations générales</h2>
              <table class="detail-table">
                <tr>
                  <th>Nom de la ville</th>
                  <td>
                    <span class="ville-display">
                      <i class="fas fa-city ville-icon"></i>
                      ${ville.libelle || 'Non spécifié'}
                    </span>
                   </span>
                 </span>
                <tr>
                  <th>Pays</th>
                  <td>
                    <span class="badge badge-pays">
                      <i class="fas fa-globe-americas me-1"></i>
                      ${paysLabel}
                    </span>
                   </span>
                 </span>
                <tr>
                  <th>Statut</th>
                  <td>
                    <span class="badge badge-${statusColor}">
                      <i class="fas ${statusIcon} me-1"></i>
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
              <div class="stat-box stat-ville">
                <span class="stat-label">Ville</span>
                <span class="stat-value">${ville.libelle || 'N/A'}</span>
              </div>
              <div class="stat-box stat-pays">
                <span class="stat-label">Pays</span>
                <span class="stat-value">${paysLabel}</span>
              </div>
            </div>
            
            <div class="qr-section text-center mt-4">
              <div class="qr-placeholder">
                <i class="fas fa-city fa-3x text-muted"></i>
              </div>
              <p class="mt-2 small text-muted">Document officiel - ${ville.libelle}</p>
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
    
    this.villes.forEach((ville, index) => {
      const paysLabel = this.getPaysLabel(ville);
      const dateCreation = this.formatDateShort(ville.createdAt);
      
      tableRows += `
        <tr>
          <td>${index + 1} </span>
          <td>
            <span class="ville-name">
              <i class="fas fa-city me-1"></i>
              ${ville.libelle || '-'}
            </span>
           </span>
          <td>
            <span class="badge badge-pays">
              <i class="fas fa-globe-americas me-1"></i>
              ${paysLabel}
            </span>
           </span>
          <td>${dateCreation} </span>
         </span>
      `;
    });

    const totalVilles = this.villes.length;

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Impression - Liste des Villes</title>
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
            <h1>Liste des villes</h1>
            <p class="print-date">Imprimé le ${new Date().toLocaleDateString('fr-FR')} à ${new Date().toLocaleTimeString('fr-FR')}</p>
            <p class="print-summary">Total: ${totalVilles} ville(s)</p>
          </div>
        
          <table class="print-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Ville</th>
                <th>Pays</th>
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
      
      .badge {
        display: inline-block;
        padding: 3px 8px;
        border-radius: 4px;
        font-size: 11px;
        font-weight: normal;
      }
      
      .badge-success {
        background-color: #28a745;
        color: white;
      }
      
      .badge-warning {
        background-color: #ffc107;
        color: #333;
      }
      
      .badge-danger {
        background-color: #dc3545;
        color: white;
      }
      
      .badge-info {
        background-color: #17a2b8;
        color: white;
      }
      
      .badge-pays {
        background-color: #e3f2fd;
        color: #0d47a1;
        border: 1px solid #90caf9;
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
      
      .ville-display {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      
      .ville-icon {
        color: #007bff;
        font-size: 1.2em;
      }
      
      .ville-name {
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
      
      .stat-ville {
        background: linear-gradient(135deg, #17a2b8 0%, #117a8b 100%);
      }
      
      .stat-pays {
        background: linear-gradient(135deg, #28a745 0%, #1e7e34 100%);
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
        
        .badge, .stat-box, .official-stamp, .watermark {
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