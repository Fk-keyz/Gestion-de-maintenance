import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormGroup, FormBuilder, Validators, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { Subject } from 'rxjs';
import { takeUntil, debounceTime, distinctUntilChanged } from 'rxjs/operators';
import Swal from 'sweetalert2';

import { Filiale, FilialeRequest, PaginatedApiResponse } from '../../Model/filial';
import { FilialeService } from '../../Service/filiale.service';
import { PaysService } from '../../Service/pays.service';

@Component({
  selector: 'app-filial',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, FormsModule],
  templateUrl: './filial.component.html',
  styleUrls: ['./filial.component.css']
})
export class FilialComponent implements OnInit, OnDestroy {
  // Données
  allFiliales: Filiale[] = [];
  filiales: Filiale[] = [];
  
  // États
  isEditing = false;
  loading = false;
  saving = false;
  loadingPays = false;
  
  // Sélection et recherche
  currentFilialeId: string | null = null;
  searchTerm = '';
  
  // Pagination (front-end)
  currentPage = 0;
  pageSize = 10;
  pageSizeOptions = [5, 10, 20, 50];
  totalElements = 0;
  totalPages = 0;

  isDemarrageEnCours = false;
  isAnnulationEnCours = false;
  
  // Liste des pays disponibles pour le formulaire
  availableCountries: string[] = [];
  
  // Gestion des abonnements
  private destroy$ = new Subject<void>();
  private searchSubject = new Subject<string>();
  
  // Formulaire
  filialeForm: FormGroup;

  constructor(
    private fb: FormBuilder,
    private filialeService: FilialeService,
    private paysService: PaysService
  ) {
    console.log('🔧 FilialComponent initialisé');
    this.filialeForm = this.fb.group({
      nom: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(300)]],
      pays: ['', [Validators.required]],
      adresse: ['', [Validators.maxLength(500)]]
    });
  }

  ngOnInit(): void {
    console.log('🔧 ngOnInit démarré');
    
    this.loadAllFiliales();
    this.loadPays();
    
    this.searchSubject.pipe(
      debounceTime(500),
      distinctUntilChanged(),
      takeUntil(this.destroy$)
    ).subscribe(searchTerm => {
      console.log('🔍 Recherche déclenchée:', searchTerm);
      this.performFrontEndSearch(searchTerm);
    });
    
    this.filialeService.loadingState$
      .pipe(takeUntil(this.destroy$))
      .subscribe(loading => {
        console.log('🔄 État de chargement filiales:', loading);
        this.loading = loading;
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  get f() {
    return this.filialeForm.controls;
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

  private showConfirmDelete(nom: string): Promise<boolean> {
    return Swal.fire({
      title: 'Confirmation de suppression',
      html: `
        <div class="text-center">
          <i class="fas fa-trash-alt" style="font-size: 48px; color: #dc3545; margin-bottom: 15px;"></i>
          <p>Êtes-vous sûr de vouloir supprimer la filiale :</p>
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

  loadAllFiliales(): void {
    console.log('📥 Chargement de toutes les filiales');
    this.loading = true;
    
    this.filialeService.getAllFiliales()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response: any) => {
          this.loading = false;
          console.log('✅ Réception données:', response);
          
          if (response.code === 200 && response.data) {
            if (Array.isArray(response.data)) {
              this.allFiliales = response.data;
            } else if (response.data.content && Array.isArray(response.data.content)) {
              this.allFiliales = response.data.content;
            } else {
              this.allFiliales = [];
            }
            
            console.log(`📊 ${this.allFiliales.length} filiales chargées`);
            
            this.performFrontEndSearch(this.searchTerm);
          } else {
            this.showBackendError(response, 'Erreur lors du chargement');
            this.resetData();
          }
        },
        error: (error: any) => {
          this.loading = false;
          console.error('❌ Erreur chargement filiales:', error);
          this.showBackendError(error, 'Erreur lors du chargement des filiales');
          this.resetData();
        }
      });
  }

  loadFiliales(): void {
    this.loadAllFiliales();
  }

  // ==================== RECHERCHE FRONT-END ====================

  onSearchInput(): void {
    console.log('🔍 Input recherche:', this.searchTerm);
    this.searchSubject.next(this.searchTerm);
  }

  private performFrontEndSearch(searchTerm: string): void {
    console.log('🔍 Exécution recherche front-end:', searchTerm);
    
    if (!searchTerm || searchTerm.trim() === '') {
      this.filiales = [...this.allFiliales];
      this.totalElements = this.allFiliales.length;
      this.totalPages = Math.ceil(this.totalElements / this.pageSize);
      this.currentPage = 0;
      return;
    }

    const searchLower = searchTerm.toLowerCase().trim();
    const filteredFiliales = this.allFiliales.filter(filiale => 
      filiale.nom?.toLowerCase().includes(searchLower) ||
      filiale.pays?.toLowerCase().includes(searchLower) ||
      filiale.adresse?.toLowerCase().includes(searchLower)
    );

    this.filiales = filteredFiliales;
    this.totalElements = filteredFiliales.length;
    this.totalPages = Math.ceil(this.totalElements / this.pageSize);
    
    if (this.currentPage >= this.totalPages && this.totalPages > 0) {
      this.currentPage = 0;
    }
    
    if (filteredFiliales.length === 0 && searchTerm.trim() !== '') {
      this.showInfo(`Aucune filiale trouvée pour "${searchTerm}"`, 'Recherche');
    }
  }

  clearSearch(): void {
    console.log('🧹 Effacement recherche');
    this.searchTerm = '';
    this.currentPage = 0;
    this.performFrontEndSearch('');
  }

  refreshList(): void {
    console.log('🔄 Rafraîchissement liste');
    this.searchTerm = '';
    this.currentPage = 0;
    this.loadAllFiliales();
  }

  // ==================== CHARGEMENT DES PAYS ====================

  loadPays(): void {
    console.log('🌍 Début chargement pays');
    this.loadingPays = true;
    
    this.paysService.getAllCountries()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (pays: any[]) => {
          console.log('✅ Pays récupérés:', pays.length, 'pays');
          
          this.availableCountries = pays
            .map(p => p.libelle)
            .filter((libelle): libelle is string => 
              libelle !== undefined && libelle !== null && libelle.trim() !== ''
            )
            .sort((a, b) => a.localeCompare(b));
          
          console.log('🌍 Pays disponibles:', {
            count: this.availableCountries.length,
            countries: this.availableCountries
          });
          
          this.loadingPays = false;
        },
        error: (error: any) => {
          console.error('❌ Erreur chargement pays:', error);
          
          this.paysService.getAllSimple()
            .pipe(takeUntil(this.destroy$))
            .subscribe({
              next: (pays: any[]) => {
                this.availableCountries = pays
                  .map(p => p.libelle)
                  .filter((libelle): libelle is string => 
                    libelle !== undefined && libelle !== null && libelle.trim() !== ''
                  )
                  .sort((a, b) => a.localeCompare(b));
                this.loadingPays = false;
              },
              error: (error2: any) => {
                console.error('❌ Erreur getAllSimple():', error2);
                this.showBackendError(error2, 'Erreur lors du chargement des pays');
                this.availableCountries = ['France', 'Maroc', 'Algérie', 'Tunisie', 'Sénégal'];
                this.loadingPays = false;
              }
            });
        }
      });
  }

  // ==================== CRUD OPERATIONS ====================

  editFiliale(filiale: Filiale): void {
    console.log('✏️ Édition filiale:', filiale.nom);
    this.isEditing = true;
    this.currentFilialeId = filiale.publicId;
    
    this.filialeForm.patchValue({
      nom: filiale.nom,
      pays: filiale.pays,
      adresse: filiale.adresse || ''
    });
    
    this.filialeForm.markAsUntouched();
  }

  async deleteFiliale(publicId: string, nom: string): Promise<void> {
    const confirmed = await this.showConfirmDelete(nom);
    
    if (confirmed) {
      this.showLoading('Suppression en cours...');

      this.filialeService.deleteFiliale(publicId)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (response: any) => {
            this.closeLoading();
            console.log('✅ Réponse suppression:', response);
            if (response.code === 200) {
              this.showSuccess('Filiale supprimée avec succès');
              this.loadAllFiliales();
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

  saveFiliale(): void {
    console.log('💾 Sauvegarde filiale');
    
    if (this.filialeForm.invalid || this.filialeForm.get('nom')?.value?.trim() === '') {
      console.log('❌ Formulaire invalide');
      this.markFormGroupTouched(this.filialeForm);
      this.showValidationError('Veuillez remplir correctement tous les champs obligatoires');
      return;
    }

    const selectedPays = this.filialeForm.get('pays')?.value;
    if (!selectedPays || selectedPays.trim() === '') {
      this.showValidationError('Veuillez sélectionner un pays');
      return;
    }

    this.saving = true;
    this.showLoading(this.isEditing ? 'Mise à jour en cours...' : 'Création en cours...');

    const filialeData: FilialeRequest = {
      nom: this.filialeForm.get('nom')?.value?.trim(),
      pays: selectedPays.trim(),
      adresse: this.filialeForm.get('adresse')?.value?.trim() || null
    };
    
    console.log('📤 Données à envoyer:', filialeData);
    
    if (this.isEditing && this.currentFilialeId) {
      this.updateFiliale(this.currentFilialeId, filialeData);
    } else {
      this.createFiliale(filialeData);
    }
  }

  private createFiliale(filialeData: FilialeRequest): void {
    console.log('➕ Création nouvelle filiale');
    
    this.filialeService.createFiliale(filialeData)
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

  private updateFiliale(publicId: string, filialeData: FilialeRequest): void {
    console.log('🔄 Mise à jour filiale ID:', publicId);
    
    this.filialeService.updateFiliale(publicId, filialeData)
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
      this.showSuccess(`Filiale ${operation} avec succès`);
      this.loadAllFiliales();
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
    this.currentFilialeId = null;
    this.filialeForm.reset();
  }

  // ==================== PAGINATION FRONT-END ====================

  get startIndex(): number {
    return this.totalElements > 0 ? this.currentPage * this.pageSize + 1 : 0;
  }

  get endIndex(): number {
    const end = (this.currentPage + 1) * this.pageSize;
    return Math.min(end, this.totalElements);
  }

  get paginatedFiliales(): Filiale[] {
    const start = this.currentPage * this.pageSize;
    const end = start + this.pageSize;
    return this.filiales.slice(start, end);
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
    this.allFiliales = [];
    this.filiales = [];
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

  // ==================== MÉTHODES POUR LE TEMPLATE ====================

  formatAdresse(adresse: string | null | undefined): string {
    if (!adresse) return 'Non renseignée';
    return adresse.length > 50 ? adresse.substring(0, 50) + '...' : adresse;
  }

  hasAdresse(filiale: Filiale): boolean {
    return !!filiale.adresse && filiale.adresse.trim() !== '';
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
        year: 'numeric'
      });
    } catch {
      return 'Date invalide';
    }
  }

  formatDateForPrint(date: Date | string | undefined): string {
    if (!date) return 'N/A';
    try {
      const d = new Date(date);
      return d.toLocaleDateString('fr-FR', {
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

  getTotalCount(): number {
    return this.totalElements;
  }

  getUniqueCountriesCount(): number {
    const uniqueCountries = [...new Set(this.allFiliales
      .map(f => f.pays)
      .filter(Boolean))];
    return uniqueCountries.length;
  }

  // ==================== MÉTHODES DE DEBUG ====================

  testConnection(): void {
    console.log('🔌 Test connexion services...');
    
    this.filialeService.testConnection().subscribe({
      next: (response) => {
        console.log('✅ FilialeService OK:', response);
        this.showSuccess('Connexion au service Filiale réussie');
      },
      error: (error) => {
        console.error('❌ FilialeService erreur:', error);
        this.showBackendError(error, 'Erreur de connexion au service Filiale');
      }
    });
    
    this.paysService.testConnection().subscribe({
      next: (response) => {
        console.log('✅ PaysService OK:', response);
        this.showSuccess('Connexion au service Pays réussie');
      },
      error: (error) => {
        console.error('❌ PaysService erreur:', error);
        this.showBackendError(error, 'Erreur de connexion au service Pays');
      }
    });
  }

  // ==================== MÉTHODES D'IMPRESSION ====================

  private logoPath = '/logo.jpeg';

  imprimerFiliale(filiale: Filiale): void {
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      this.showValidationError('Veuillez autoriser les pop-ups pour l\'impression');
      return;
    }

    const htmlContent = this.genererContenuImpressionFiliale(filiale);
    
    printWindow.document.write(htmlContent);
    printWindow.document.close();
    printWindow.focus();
    
    printWindow.onload = () => {
      printWindow.print();
    };
  }

  imprimerToutesFiliales(): void {
    if (this.filiales.length === 0) {
      this.showValidationError('Aucune filiale à imprimer');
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

  private genererContenuImpressionFiliale(filiale: Filiale): string {
    const dateCreation = this.formatDateForPrint(filiale.createdAt);
    const dateModification = filiale.updatedAt ? this.formatDateForPrint(filiale.updatedAt) : 'Jamais';
    const adresse = filiale.adresse || 'Non renseignée';

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Impression - Détail Filiale</title>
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
            <h1>Fiche détaillée de la filiale</h1>
            <p class="print-date">Imprimé le ${new Date().toLocaleDateString('fr-FR')} à ${new Date().toLocaleTimeString('fr-FR')}</p>
          </div>
          
          <div class="filiale-detail-print">
            <div class="info-section">
              <h2>Informations générales</h2>
              <table class="detail-table">
                <tr>
                  <th>Nom</th>
                  <td>
                    <span class="filiale-display">
                      <i class="fas fa-building filiale-icon"></i>
                      ${filiale.nom || 'Non spécifié'}
                    </span>
                   </span>
                 </span>
                <tr>
                  <th>Pays</th>
                  <td>
                    <span class="badge badge-pays">
                      <i class="fas fa-globe-americas me-1"></i>
                      ${filiale.pays || 'Non spécifié'}
                    </span>
                   </span>
                 </span>
                <tr>
                  <th>Adresse</th>
                  <td>
                    <span class="adresse-display">
                      <i class="fas fa-map-marker-alt me-1"></i>
                      ${adresse}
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
              <div class="stat-box stat-filiale">
                <span class="stat-label">Filiale</span>
                <span class="stat-value">${filiale.nom || 'N/A'}</span>
              </div>
              <div class="stat-box stat-pays">
                <span class="stat-label">Pays</span>
                <span class="stat-value">${filiale.pays || 'N/A'}</span>
              </div>
            </div>
            
            <div class="qr-section text-center mt-4">
              <div class="qr-placeholder">
                <i class="fas fa-building fa-3x text-muted"></i>
              </div>
              <p class="mt-2 small text-muted">Document officiel - ${filiale.nom}</p>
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
    
    this.paginatedFiliales.forEach((filiale, index) => {
      const adresse = filiale.adresse || '-';
      tableRows += `
        <tr>
          <td>${this.startIndex + index} </span>
          <td>
            <span class="filiale-name">
              <i class="fas fa-building me-1"></i>
              ${filiale.nom || '-'}
            </span>
           </span>
          <td>
            <span class="badge badge-pays">
              <i class="fas fa-globe-americas me-1"></i>
              ${filiale.pays || '-'}
            </span>
           </span>
          <td>
            <span class="adresse-display">
              <i class="fas fa-map-marker-alt me-1"></i>
              ${adresse}
            </span>
           </span>
          <td>${this.formatDateForPrint(filiale.createdAt)}</span>
         </span>
      `;
    });

    const totalFiliales = this.totalElements;
    const paysCount = this.getUniqueCountriesCount();
    const filialesAvecAdresse = this.filiales.filter(f => this.hasAdresse(f)).length;

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Impression - Liste des Filiales</title>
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
            <h1>Liste des filiales</h1>
            <p class="print-date">Imprimé le ${new Date().toLocaleDateString('fr-FR')} à ${new Date().toLocaleTimeString('fr-FR')}</p>
            <p class="print-summary">Total: ${totalFiliales} filiale(s) (${filialesAvecAdresse} avec adresse)</p>
          </div>
          
          <div class="stats-section">
            <div class="stat-box stat-total">
              <span class="stat-label">Total Filiales</span>
              <span class="stat-value">${totalFiliales}</span>
            </div>
            <div class="stat-box stat-pays-total">
              <span class="stat-label">Pays représentés</span>
              <span class="stat-value">${paysCount}</span>
            </div>
          </div>
          
          <table class="print-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Nom de la filiale</th>
                <th>Pays</th>
                <th>Adresse</th>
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
        padding: 12px;
        text-align: left;
        font-weight: bold;
        border: 1px solid #0056b3;
      }
      
      .print-table td {
        padding: 10px 12px;
        border: 1px solid #ddd;
      }
      
      .print-table tr:nth-child(even) {
        background-color: #f9f9f9;
      }
      
      .badge {
        display: inline-block;
        padding: 4px 8px;
        border-radius: 4px;
        font-size: 12px;
        font-weight: normal;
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
      
      .filiale-display {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      
      .filiale-icon {
        color: #007bff;
        font-size: 1.2em;
      }
      
      .filiale-name {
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
      
      .stat-pays-total {
        background: linear-gradient(135deg, #17a2b8 0%, #117a8b 100%);
      }
      
      .stat-filiale {
        background: linear-gradient(135deg, #28a745 0%, #1e7e34 100%);
      }
      
      .stat-pays {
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
        
        .badge-pays {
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