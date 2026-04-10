import { Component, OnInit } from '@angular/core';
import { FormGroup, FormBuilder, Validators, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';
import Swal from 'sweetalert2';
import { Acteur } from '../../Model/acteur';
import { PageRequest, ApiResponse } from '../../Model/filial';
import { Statuts } from '../../Model/statuts';
import { PaginatedApiResponse, PageResponse } from '../../rapport.service';
import { ActeurService } from '../../Service/acteur.service';
import { FilialeService } from '../../Service/filiale.service';
import { StatutsService } from '../../Service/statuts.service';
import { Filiale, AuthService } from '../Auth/auth.service';
import { CommonModule } from '@angular/common';
import { Page, UrgenceService } from '../../Service/urgence.service';
import { Urgence, UrgenceFiltreParams } from '../../Model/urgence';
import * as XLSX from 'xlsx';

@Component({
  selector: 'app-adurgence',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, FormsModule],
  templateUrl: './adurgence.component.html',
  styleUrls: ['./adurgence.component.css']
})
export class ADurgenceComponent implements OnInit {
  searchTerm = '';
  loading = false;
  saving = false;

  urgences: Urgence[] = [];
  filteredUrgences: Urgence[] = [];
  acteurs: Acteur[] = [];
  statutsList: Statuts[] = [];
  filiales: Filiale[] = [];
  userFiliale: string = '';
  userRole: string = '';

  currentPage = 0;
  pageSize = 10;
  totalPages = 0;
  totalElements = 0;
  paginatedUrgences: Urgence[] = [];

  showFilters = false;
  filtreForm: FormGroup;

  showDetails = false;
  selectedUrgence: Urgence | null = null;

  showCloturePopup = false;
  urgenceToCloture: Urgence | null = null;
  clotureForm: FormGroup;

  private destroy$ = new Subject<void>();

  constructor(
    private fb: FormBuilder,
    public urgenceService: UrgenceService,
    private acteurService: ActeurService,
    private statutsService: StatutsService,
    private authService: AuthService,
    private filialeService: FilialeService,
    private router: Router
  ) {
    this.filtreForm = this.fb.group({
      filiale: [''],
      description: [''],
      dateButoireDebut: [''],
      dateButoireFin: [''],
      dateSaisieDebut: [''],
      dateSaisieFin: [''],
      acteurId: [''],
      priorite: [''],
      obervationFiliale: [''],
      statutsId: [''],
      etat: ['']
    });

    this.clotureForm = this.fb.group({
      recommandationDirection: ['', [Validators.required, Validators.minLength(10), Validators.maxLength(1000)]]
    });
  }

  get ff() { return this.filtreForm.controls; }
  get cf() { return this.clotureForm.controls; }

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
    
    const now = new Date();
    const formattedDate = now.toLocaleDateString('fr-FR');
    const formattedTime = now.toLocaleTimeString('fr-FR');
    
    htmlContent += `
      <hr class="my-3">
      <div class="text-muted small">
        <i class="fas fa-clock me-1"></i> ${formattedDate} à ${formattedTime}
      </div>
    `;
    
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

  private showConfirmCloture(): Promise<boolean> {
    return Swal.fire({
      title: 'Confirmation de clôture',
      html: `
        <div class="text-center">
          <i class="fas fa-check-circle" style="font-size: 48px; color: #28a745; margin-bottom: 15px;"></i>
          <p>Êtes-vous sûr de vouloir clôturer cette urgence ?</p>
          <p class="text-warning">Cette action est irréversible</p>
        </div>
      `,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Oui, clôturer',
      cancelButtonText: 'Annuler',
      confirmButtonColor: '#28a745',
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

  ngOnInit(): void {
    this.loadData();
    this.loadUserInfo();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  loadData(): void {
    this.loadUrgences();
    this.loadActeurs();
    this.loadStatuts();
    this.loadFiliales();
  }

  loadUserInfo(): void {
    const currentUser = this.authService.getCurrentUser();
    this.userFiliale = currentUser?.filiale || '';
    this.userRole = this.authService.getUserRole() || '';
  }

  loadUrgences(): void {
    this.loading = true;

    const paginationParams: PageRequest = {
      page: this.currentPage,
      size: this.pageSize
    };

    this.urgenceService.getAllUrgencesPaginated(paginationParams)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response: PaginatedApiResponse<Urgence>) => {
          if (response.data) {
            this.handlePaginatedResponse(response.data);
          }
          this.loading = false;
        },
        error: (error: any) => {
          console.error('❌ Erreur chargement urgences:', error);
          this.showBackendError(error, 'Erreur lors du chargement des urgences');
          this.loading = false;
        }
      });
  }

  loadActeurs(): void {
    this.acteurService.getAllActeurs()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response: ApiResponse<Acteur[]>) => {
          if (response.code === 200) {
            this.acteurs = response.data.filter(a => a.status === 'DISPONIBLE');
          }
        },
        error: (error) => {
          console.error('❌ Erreur chargement acteurs:', error);
          this.showBackendError(error, 'Erreur lors du chargement des acteurs');
        }
      });
  }

  loadStatuts(): void {
    this.statutsService.getAllStatuts()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response: ApiResponse<Statuts[]>) => {
          if (response.code === 200) {
            this.statutsList = response.data.filter(s => s.status === 'DISPONIBLE');
          }
        },
        error: (error) => {
          console.error('❌ Erreur chargement statuts:', error);
          this.showBackendError(error, 'Erreur lors du chargement des statuts');
        }
      });
  }

  loadFiliales(): void {
    this.filialeService.getAllFiliales()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response: any) => {
          if (response?.code === 200) {
            if (response.data?.content && Array.isArray(response.data.content)) {
              this.filiales = response.data.content;
            } else if (Array.isArray(response.data)) {
              this.filiales = response.data;
            }
          }
        },
        error: (error) => {
          console.error('❌ Erreur chargement filiales:', error);
          this.showBackendError(error, 'Erreur lors du chargement des filiales');
        }
      });
  }

  private handlePaginatedResponse(page: PageResponse<Urgence>): void {
    this.urgences = page.content || [];

    if (this.userRole !== 'DGAP' && this.userFiliale !== 'ALL') {
      this.filteredUrgences = this.urgences.filter(u => u.filiale === this.userFiliale);
    } else {
      this.filteredUrgences = [...this.urgences];
    }

    this.totalElements = this.filteredUrgences.length;
    this.totalPages = Math.ceil(this.totalElements / this.pageSize);
    this.currentPage = 0;
    this.updatePagination();
  }

  // ==================== MÉTHODES CLÔTURE ====================

  showCloturePopupDialog(urgence: Urgence): void {
    if (!this.canCloturer(urgence)) {
      this.showValidationError('Vous n\'êtes pas autorisé à clôturer cette urgence');
      return;
    }

    this.urgenceToCloture = urgence;
    this.showCloturePopup = true;

    this.clotureForm.reset({
      recommandationDirection: urgence.recommandationDirection || ''
    });

    setTimeout(() => {
      const textarea = document.querySelector('textarea[formControlName="recommandationDirection"]') as HTMLTextAreaElement;
      if (textarea) textarea.focus();
    }, 100);
  }

  confirmCloture(): void {
    if (this.clotureForm.invalid) {
      this.markFormGroupTouched(this.clotureForm);
      this.showValidationError('Veuillez saisir une recommandation valide (minimum 10 caractères)');
      return;
    }

    if (!this.urgenceToCloture) return;

    this.showConfirmCloture().then((confirmed) => {
      if (!confirmed) return;

      const recommandation = this.clotureForm.value.recommandationDirection;
      this.saving = true;
      this.showLoading('Clôture en cours...');

      console.log(`🔗 Clôture ID: ${this.urgenceToCloture!.publicId}`);

      this.urgenceService.cloturerUrgence(this.urgenceToCloture!.publicId, recommandation)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (response: ApiResponse<Urgence>) => {
            this.closeLoading();
            console.log('✅ Réponse clôture:', response);

            if (response.code === 200) {
              this.showSuccess(response.description || 'Urgence clôturée avec succès');

              if (response.data) {
                const index = this.filteredUrgences.findIndex(u => u.publicId === this.urgenceToCloture?.publicId);
                if (index !== -1) {
                  this.filteredUrgences[index] = {
                    ...this.filteredUrgences[index],
                    ...response.data,
                    etat: 'CLOTURE',
                    recommandationDirection: recommandation
                  };
                  this.updatePagination();
                }

                if (this.selectedUrgence?.publicId === this.urgenceToCloture?.publicId) {
                  this.selectedUrgence = this.filteredUrgences[index];
                }
              }

              this.showCloturePopup = false;
              this.urgenceToCloture = null;
              this.clotureForm.reset();

              setTimeout(() => {
                this.refreshData();
              }, 1000);
            } else {
              this.showBackendError({
                message: response.description || 'Erreur lors de la clôture'
              }, 'Erreur');
            }
            this.saving = false;
          },
          error: (error: any) => {
            this.closeLoading();
            console.error('❌ Erreur clôture:', error);

            let errorMsg = 'Erreur lors de la clôture';
            if (error.status === 400) {
              errorMsg = 'Données invalides pour la clôture';
            } else if (error.status === 404) {
              errorMsg = 'Urgence non trouvée';
            } else if (error.status === 500) {
              errorMsg = 'Erreur serveur lors de la clôture';
            } else if (error.message) {
              errorMsg = error.message;
            }

            this.showBackendError(error, errorMsg);
            this.saving = false;
          }
        });
    });
  }

  closeCloturePopup(): void {
    if (this.saving) return;
    this.showCloturePopup = false;
    this.urgenceToCloture = null;
    this.clotureForm.reset();
  }

  // ==================== MÉTHODES FILTRES ====================

  applyFilters(): void {
    const filtreParams: UrgenceFiltreParams = {
      page: 0,
      size: 100,
      recommandationDirection: undefined
    };

    const formValues = this.filtreForm.value;

    if (formValues.filiale) {
      filtreParams.filiale = formValues.filiale;
    } else if (this.userRole !== 'ADMIN' && this.userFiliale !== 'ALL') {
      filtreParams.filiale = this.userFiliale;
    }

    if (formValues.description) {
      filtreParams.description = formValues.description;
    }
    if (formValues.dateButoireDebut) {
      filtreParams.dateButoireDebut = formValues.dateButoireDebut;
    }
    if (formValues.dateButoireFin) {
      filtreParams.dateButoireFin = formValues.dateButoireFin;
    }
    if (formValues.dateSaisieDebut) {
      filtreParams.dateSaisieDebut = formValues.dateSaisieDebut;
    }
    if (formValues.dateSaisieFin) {
      filtreParams.dateSaisieFin = formValues.dateSaisieFin;
    }
    if (formValues.acteurId) {
      const acteur = this.acteurs.find(a => a.publicId === formValues.acteurId);
      if (acteur) {
        filtreParams.acteurLibelle = acteur.libelle;
      }
    }
    if (formValues.priorite) {
      filtreParams.priorite = formValues.priorite;
    }
    if (formValues.obervationFiliale) {
      filtreParams.obervationFiliale = formValues.obervationFiliale;
    }
    if (formValues.statutsId) {
      const statut = this.statutsList.find(s => s.publicId === formValues.statutsId);
      if (statut) {
        filtreParams.statutsLibelle = statut.libelle;
      }
    }
    if (formValues.etat) {
      filtreParams.etat = formValues.etat;
    }

    console.log('🔍 Paramètres de filtrage envoyés:', filtreParams);

    this.loading = true;
    this.showLoading('Filtrage en cours...');

    this.urgenceService.filterUrgences(filtreParams)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response: ApiResponse<Page<Urgence>>) => {
          this.closeLoading();
          if (response.code === 200 && response.data) {
            this.filteredUrgences = response.data.content || [];
            this.totalElements = response.data.totalElements || this.filteredUrgences.length;
            this.totalPages = Math.ceil(this.totalElements / this.pageSize);
            this.currentPage = 0;
            this.updatePagination();
            this.showSuccess(`${this.filteredUrgences.length} urgence(s) trouvée(s)`, 'Filtrage terminé');
          }
          this.loading = false;
        },
        error: (error: any) => {
          this.closeLoading();
          console.error('❌ Erreur filtrage:', error);
          this.showBackendError(error, 'Erreur lors du filtrage des urgences');
          this.loading = false;
        }
      });
  }

  toggleFilters(): void {
    this.showFilters = !this.showFilters;
    if (!this.showFilters) {
      this.clearFilters();
    }
  }

  clearFilters(): void {
    this.filtreForm.reset();
    if (this.userRole !== 'ADMIN' && this.userFiliale !== 'ALL') {
      this.filtreForm.patchValue({
        filiale: this.userFiliale
      });
    }
    this.loadUrgences();
  }

  searchUrgences(): void {
    if (!this.searchTerm.trim()) {
      this.clearSearch();
      return;
    }

    const filtreParams: UrgenceFiltreParams = {
      page: 0,
      size: 100,
      description: this.searchTerm,
      recommandationDirection: undefined
    };

    if (this.userRole !== 'ADMIN' && this.userFiliale !== 'ALL') {
      filtreParams.filiale = this.userFiliale;
    }

    this.loading = true;
    this.showLoading('Recherche en cours...');

    this.urgenceService.filterUrgences(filtreParams)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response: ApiResponse<Page<Urgence>>) => {
          this.closeLoading();
          if (response.code === 200 && response.data) {
            this.filteredUrgences = response.data.content || [];
            this.totalElements = response.data.totalElements || this.filteredUrgences.length;
            this.totalPages = Math.ceil(this.totalElements / this.pageSize);
            this.currentPage = 0;
            this.updatePagination();
            this.showSuccess(`${this.filteredUrgences.length} urgence(s) trouvée(s)`, 'Recherche terminée');
          }
          this.loading = false;
        },
        error: (error: any) => {
          this.closeLoading();
          console.error('❌ Erreur recherche:', error);
          this.showBackendError(error, 'Erreur lors de la recherche');
          this.loading = false;
        }
      });
  }

  clearSearch(): void {
    this.searchTerm = '';
    this.loadUrgences();
  }

  // ==================== MÉTHODES UTILITAIRES ====================

  hasRecommandation(urgence: Urgence): boolean {
    return this.urgenceService.hasRecommandation(urgence);
  }

  getRecommandationBadgeClass(urgence: Urgence): string {
    return this.urgenceService.getRecommandationBadgeClass(urgence);
  }

  getEtatBadgeClass(urgence: Urgence): string {
    return this.urgenceService.getEtatBadgeClass(urgence);
  }

  getPrioriteBadgeClass(urgence: Urgence): string {
    return this.urgenceService.getPrioriteBadgeClass(urgence);
  }

  getFilialeName(filialeId: string): string {
    if (!filialeId) return 'N/A';
    const filiale = this.filiales.find(f => f.publicId === filialeId);
    return filiale ? filiale.nom : filialeId;
  }

  getActeurLibelle(urgence: Urgence): string {
    if (!urgence.acteur) return 'Non défini';
    const acteur = this.acteurs.find(a => a.publicId === urgence.acteur?.publicId);
    return acteur ? acteur.libelle : 'Non trouvé';
  }

  getStatutsLibelle(urgence: Urgence): string {
    if (!urgence.statuts) return 'Non défini';
    const statut = this.statutsList.find(s => s.publicId === urgence.statuts?.publicId);
    return statut ? statut.libelle : 'Non trouvé';
  }

  isUrgent(urgence: Urgence): boolean {
    return this.urgenceService.isUrgent(urgence);
  }

  isCloturee(urgence: Urgence): boolean {
    return this.urgenceService.isCloturee(urgence);
  }

  canCloturer(urgence: Urgence): boolean {
    return urgence.etat === 'OUVERT' &&
      (this.userRole === 'DGAP' ||
        this.userFiliale === 'ALL' ||
        this.userFiliale === urgence.filiale);
  }

  formatDateDisplay(date: Date | string): string {
    if (!date) return 'N/A';
    const d = new Date(date);
    return d.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
  }

  formatDateTimeDisplay(date: Date | string): string {
    if (!date) return 'N/A';
    const d = new Date(date);
    return d.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  private formatDateShort(dateString?: Date | string): string {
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

  // ==================== PAGINATION ====================

  private updatePagination(): void {
    const startIndex = this.currentPage * this.pageSize;
    const endIndex = Math.min(startIndex + this.pageSize, this.filteredUrgences.length);
    this.paginatedUrgences = this.filteredUrgences.slice(startIndex, endIndex);
  }

  onPageSizeChange(): void {
    this.currentPage = 0;
    this.pageSize = Number(this.pageSize);
    this.updatePagination();
  }

  goToPage(page: number | string): void {
    if (typeof page === 'number' && page >= 0 && page < this.totalPages) {
      this.currentPage = page;
      this.updatePagination();
    }
  }

  goToFirstPage(): void {
    this.goToPage(0);
  }

  goToLastPage(): void {
    this.goToPage(this.totalPages - 1);
  }

  goToPreviousPage(): void {
    this.goToPage(this.currentPage - 1);
  }

  goToNextPage(): void {
    this.goToPage(this.currentPage + 1);
  }

  getPages(): (number | string)[] {
    const pages: (number | string)[] = [];
    const maxPagesToShow = 5;

    if (this.totalPages <= maxPagesToShow) {
      for (let i = 0; i < this.totalPages; i++) {
        pages.push(i);
      }
    } else {
      let start = Math.max(0, this.currentPage - 2);
      let end = Math.min(this.totalPages - 1, start + maxPagesToShow - 1);

      if (end - start + 1 < maxPagesToShow) {
        start = Math.max(0, end - maxPagesToShow + 1);
      }

      if (start > 0) {
        pages.push(0);
        if (start > 1) pages.push('...');
      }

      for (let i = start; i <= end; i++) {
        pages.push(i);
      }

      if (end < this.totalPages - 1) {
        if (end < this.totalPages - 2) pages.push('...');
        pages.push(this.totalPages - 1);
      }
    }

    return pages;
  }

  getDisplayPageNumber(page: number | string): string {
    if (typeof page === 'number') {
      return (page + 1).toString();
    }
    return page;
  }

  getCurrentDisplayPage(): number {
    return this.currentPage + 1;
  }

  // ==================== HELPERS ====================

  private markFormGroupTouched(formGroup: FormGroup) {
    Object.values(formGroup.controls).forEach(control => {
      control.markAsTouched();
      if (control instanceof FormGroup) {
        this.markFormGroupTouched(control);
      }
    });
  }

  refreshData(): void {
    this.loadUrgences();
  }

  goToMainUrgence(): void {
    this.router.navigate(['/urgence']);
  }

  showUrgenceDetails(urgence: Urgence): void {
    this.selectedUrgence = urgence;
    this.showDetails = true;
  }

  closeDetails(): void {
    this.showDetails = false;
    this.selectedUrgence = null;
  }

  // ==================== MÉTHODES D'EXPORT EXCEL ====================

  exporterLigneExcel(urgence: Urgence): void {
    try {
      const data = this.preparerDonneesExport([urgence]);
      const ws: XLSX.WorkSheet = XLSX.utils.json_to_sheet(data);
      const wb: XLSX.WorkBook = XLSX.utils.book_new();
      
      const colWidths = [
        { wch: 20 }, { wch: 50 }, { wch: 20 }, { wch: 15 },
        { wch: 10 }, { wch: 10 }, { wch: 20 }, { wch: 15 },
        { wch: 40 }, { wch: 60 }
      ];
      ws['!cols'] = colWidths;
      
      XLSX.utils.book_append_sheet(wb, ws, 'Urgence');
      
      const fileName = `urgence_${urgence.publicId}_${this.formatDateForFile(new Date())}.xlsx`;
      XLSX.writeFile(wb, fileName);
      
      this.showSuccess('Export Excel réussi', 'Succès');
    } catch (error) {
      console.error('❌ Erreur export Excel:', error);
      this.showBackendError(error, 'Erreur lors de l\'export Excel');
    }
  }

  exporterTableauExcel(): void {
    try {
      if (this.filteredUrgences.length === 0) {
        this.showValidationError('Aucune donnée à exporter');
        return;
      }
      
      const data = this.preparerDonneesExport(this.filteredUrgences);
      const ws: XLSX.WorkSheet = XLSX.utils.json_to_sheet(data);
      const wb: XLSX.WorkBook = XLSX.utils.book_new();
      
      const colWidths = [
        { wch: 20 }, { wch: 50 }, { wch: 20 }, { wch: 15 },
        { wch: 10 }, { wch: 10 }, { wch: 20 }, { wch: 15 },
        { wch: 40 }, { wch: 60 }
      ];
      ws['!cols'] = colWidths;
      
      XLSX.utils.book_append_sheet(wb, ws, 'Urgences');
      this.ajouterFeuilleResume(wb, data.length);
      
      const fileName = `urgences_${this.formatDateForFile(new Date())}.xlsx`;
      XLSX.writeFile(wb, fileName);
      
      this.showSuccess(`Export Excel réussi (${data.length} urgence(s))`, 'Succès');
    } catch (error) {
      console.error('❌ Erreur export Excel:', error);
      this.showBackendError(error, 'Erreur lors de l\'export Excel');
    }
  }

  private preparerDonneesExport(urgences: Urgence[]): any[] {
    return urgences.map(u => ({
      'Filiale': this.getFilialeName(u.filiale),
      'Description': u.description || '',
      'Acteur': this.getActeurLibelle(u),
      'Statut': this.getStatutsLibelle(u),
      'Priorité': u.priorite === 'URGENT' ? 'Urgent' : 'Non urgent',
      'État': u.etat === 'OUVERT' ? 'Ouvert' : 'Clôturé',
      'Date de saisie': this.formatDateTimeForExcel(u.dateSaisie),
      'Date butoire': this.formatDateForExcel(u.dateButoire),
      'Observation filiale': u.obervationFiliale || '',
      'Recommandation direction': u.recommandationDirection || '',
      'Créé le': u.createdAt ? this.formatDateTimeForExcel(u.createdAt) : '',
    }));
  }

  private ajouterFeuilleResume(wb: XLSX.WorkBook, totalLignes: number): void {
    const resumeData = [
      { 'Information': 'Date d\'export', 'Valeur': new Date().toLocaleString('fr-FR') },
      { 'Information': 'Utilisateur', 'Valeur': this.authService.getCurrentUser()?.username || 'N/A' },
      { 'Information': 'Rôle', 'Valeur': this.userRole },
      { 'Information': 'Filiale', 'Valeur': this.userFiliale === 'ALL' ? 'Toutes' : this.getFilialeName(this.userFiliale) },
      { 'Information': 'Total urgences', 'Valeur': totalLignes },
      { 'Information': 'Filtres appliqués', 'Valeur': this.getResumeFiltresPourExcel() },
    ];
    
    const wsResume: XLSX.WorkSheet = XLSX.utils.json_to_sheet(resumeData);
    XLSX.utils.book_append_sheet(wb, wsResume, 'Résumé');
  }

  private formatDateTimeForExcel(date: Date | string | undefined): string {
    if (!date) return '';
    return new Date(date).toLocaleString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  private formatDateForExcel(date: Date | string | undefined): string {
    if (!date) return '';
    return new Date(date).toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
  }

  private formatDateForFile(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${year}${month}${day}_${hours}${minutes}`;
  }

  private getResumeFiltresPourExcel(): string {
    const filters = this.filtreForm.value;
    const activeFilters: string[] = [];

    if (filters.filiale) {
      const filiale = this.filiales.find(f => f.publicId === filters.filiale);
      activeFilters.push(`Filiale: ${filiale?.nom || filters.filiale}`);
    }
    if (filters.description) {
      activeFilters.push(`Description: "${filters.description}"`);
    }
    if (filters.priorite) {
      activeFilters.push(`Priorité: ${filters.priorite}`);
    }
    if (filters.etat) {
      activeFilters.push(`État: ${filters.etat}`);
    }

    return activeFilters.length > 0 ? activeFilters.join('; ') : 'Aucun filtre';
  }

  // ==================== MÉTHODES D'IMPRESSION ====================

  private logoPath = '/logo.jpeg';

  imprimerUrgence(urgence: Urgence): void {
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      this.showValidationError('Veuillez autoriser les pop-ups pour l\'impression');
      return;
    }

    const htmlContent = this.genererContenuImpressionUrgence(urgence);
    
    printWindow.document.write(htmlContent);
    printWindow.document.close();
    printWindow.focus();
    
    printWindow.onload = () => {
      printWindow.print();
    };
  }

  imprimerToutesUrgences(): void {
    if (this.filteredUrgences.length === 0) {
      this.showValidationError('Aucune urgence à imprimer');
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

  private genererContenuImpressionUrgence(urgence: Urgence): string {
    const filialeName = this.getFilialeName(urgence.filiale);
    const acteurLibelle = this.getActeurLibelle(urgence);
    const statutsLibelle = this.getStatutsLibelle(urgence);
    const dateSaisie = this.formatDateTimeDisplay(urgence.dateSaisie);
    const dateButoire = this.formatDateDisplay(urgence.dateButoire);
    const priorite = urgence.priorite === 'URGENT' ? 'Urgent' : 'Non urgent';
    const prioriteClass = urgence.priorite === 'URGENT' ? 'badge-urgent' : 'badge-normal';
    const etat = urgence.etat === 'OUVERT' ? 'Ouvert' : 'Clôturé';
    const etatClass = urgence.etat === 'OUVERT' ? 'badge-ouvert' : 'badge-cloture';
    const recommandation = urgence.recommandationDirection || 'Aucune recommandation';
    const observation = urgence.obervationFiliale || 'Aucune observation';
    const dateCreation = urgence.createdAt ? this.formatDateTimeDisplay(urgence.createdAt) : 'Inconnue';
    const dateModification = urgence.updatedAt ? this.formatDateTimeDisplay(urgence.updatedAt) : 'Jamais';

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Impression - Détail Urgence</title>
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
              <img src="${this.logoPath}" alt="Logo Entreprise" class="company-logo" onerror="this.style.display='none'">
              <div class="company-info">
                <h2>CAGECFI</h2>
                <p>409 Rue KONFESS, quartier Tokoin • Tel: +228 22 26 84 61</p>
                <p>Email: cagecfi@cagecfi.com • Site: www.cagecfi.com</p>
              </div>
            </div>
            <hr class="header-separator">
            <h1>Fiche détaillée de l'urgence</h1>
            <p class="print-date">Imprimé le ${new Date().toLocaleDateString('fr-FR')} à ${new Date().toLocaleTimeString('fr-FR')}</p>
          </div>
          
          <div class="urgence-detail-print">
            <div class="info-section">
              <h2>Informations générales</h2>
              <table class="detail-table">
                <tr><th>Filiale</th><td><span class="badge badge-filiale"><i class="fas fa-building me-1"></i>${filialeName}</span></td></tr>
                <tr><th>Description</th><td><span class="urgence-display"><i class="fas fa-exclamation-triangle urgence-icon"></i>${urgence.description || 'N/A'}</span></span></td></tr>
                <tr><th>Acteur</th><td>${acteurLibelle}</span></td></tr>
                <tr><th>Statut</th><td>${statutsLibelle}</span></td></tr>
                <tr><th>Priorité</th><td><span class="badge ${prioriteClass}"><i class="fas ${priorite === 'Urgent' ? 'fa-exclamation-triangle' : 'fa-clock'} me-1"></i>${priorite}</span></span></td></tr>
                <tr><th>État</th><td><span class="badge ${etatClass}"><i class="fas ${etat === 'Ouvert' ? 'fa-lock-open' : 'fa-lock'} me-1"></i>${etat}</span></span></td></tr>
                <tr><th>Date de saisie</th><td><i class="fas fa-calendar-alt me-1"></i>${dateSaisie}</span></span></td></tr>
                <tr><th>Date butoire</th><td><i class="fas fa-hourglass-end me-1"></i>${dateButoire}</span></span></td></tr>
              </table>
            </div>
            
            <div class="info-section">
              <h2>Observations et recommandations</h2>
              <table class="detail-table">
                <tr><th>Observation filiale</th><td><i class="fas fa-comment me-1"></i>${observation}</span></td></tr>
                <tr><th>Recommandation direction</th><td><span class="badge badge-recommandation"><i class="fas fa-file-alt me-1"></i>${recommandation}</span></span></td></tr>
              </table>
            </div>
            
            <div class="info-section">
              <h2>Informations système</h2>
              <table class="detail-table">
                <tr><th>Date de création</th><td>${dateCreation}</span></td></tr>
                <tr><th>Dernière modification</th><td>${dateModification}</span></span></td></tr>
              </table>
            </div>
            
            <div class="qr-section text-center mt-4">
              <div class="qr-placeholder"><i class="fas fa-exclamation-triangle fa-3x text-muted"></i></div>
              <p class="mt-2 small text-muted">Document officiel - Urgence</p>
            </div>
            
            <div class="signature-section">
              <div class="row">
                <div class="col-6"><p class="mb-5">Fait à ____________________, le ________________</p></div>
                <div class="col-6 text-end"><p>Cachet et signature</p><div class="signature-placeholder"></div></div>
              </div>
            </div>
          </div>
          
          <div class="print-footer">
            <div class="footer-left"><img src="${this.logoPath}" alt="Logo" class="footer-logo" onerror="this.style.display='none'"><span class="footer-text">Document officiel</span></div>
            <div class="footer-center"><p>Généré le ${new Date().toLocaleDateString('fr-FR')} par le système de gestion</p></div>
            <div class="footer-right"><p class="page-count">Page 1 / 1</p></div>
          </div>
        </div>
      </body>
      </html>
    `;
  }

  private genererContenuImpressionTableau(): string {
    let tableRows = '';
    
    this.filteredUrgences.forEach((urgence, index) => {
      const filialeName = this.getFilialeName(urgence.filiale);
      const acteurLibelle = this.getActeurLibelle(urgence);
      const priorite = urgence.priorite === 'URGENT' ? 'Urgent' : 'Non urgent';
      const prioriteClass = urgence.priorite === 'URGENT' ? 'badge-urgent' : 'badge-normal';
      const etat = urgence.etat === 'OUVERT' ? 'Ouvert' : 'Clôturé';
      const etatClass = urgence.etat === 'OUVERT' ? 'badge-ouvert' : 'badge-cloture';
      const recommandation = urgence.recommandationDirection 
        ? (urgence.recommandationDirection.length > 50 
            ? urgence.recommandationDirection.substring(0, 47) + '...' 
            : urgence.recommandationDirection)
        : '-';
      const description = urgence.description 
        ? (urgence.description.length > 60 
            ? urgence.description.substring(0, 57) + '...' 
            : urgence.description)
        : '-';

      tableRows += `
        <tr>
          <td>${index + 1}</span>
          <td><span class="badge badge-filiale"><i class="fas fa-building me-1"></i>${filialeName}</span></span>
          <td><span class="urgence-name"><i class="fas fa-exclamation-triangle me-1"></i>${description}</span></span>
          <td>${acteurLibelle}</span>
          <td><span class="badge ${prioriteClass}"><i class="fas ${priorite === 'Urgent' ? 'fa-exclamation-triangle' : 'fa-clock'} me-1"></i>${priorite}</span></span>
          <td><span class="badge ${etatClass}"><i class="fas ${etat === 'Ouvert' ? 'fa-lock-open' : 'fa-lock'} me-1"></i>${etat}</span></span>
          <td><span class="badge badge-recommandation"><i class="fas fa-file-alt me-1"></i>${recommandation}</span></span>
          <td>${this.formatDateShort(urgence.dateSaisie)}</span>
        </tr>
      `;
    });

    const totalUrgences = this.filteredUrgences.length;
    const urgentes = this.filteredUrgences.filter(u => u.priorite === 'URGENT').length;
    const ouvertes = this.filteredUrgences.filter(u => u.etat === 'OUVERT').length;
    const cloturees = this.filteredUrgences.filter(u => u.etat === 'CLOTURE').length;

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Impression - Liste des Urgences</title>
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
              <img src="${this.logoPath}" alt="Logo Entreprise" class="company-logo" onerror="this.style.display='none'">
              <div class="company-info">
                <h2>CAGECFI</h2>
                <p>409 Rue KONFESS, quartier Tokoin • Tel: +228 22 26 84 61</p>
                <p>Email: cagecfi@cagecfi.com • Site: www.cagecfi.com</p>
              </div>
            </div>
            <hr class="header-separator">
            <h1>Liste des urgences</h1>
            <p class="print-date">Imprimé le ${new Date().toLocaleDateString('fr-FR')} à ${new Date().toLocaleTimeString('fr-FR')}</p>
            <p class="print-summary">Total: ${totalUrgences} urgence(s) trouvée(s)</p>
          </div>
          
          <div class="stats-section">
            <div class="stat-box stat-total"><span class="stat-label">Total</span><span class="stat-value">${totalUrgences}</span></div>
            <div class="stat-box stat-urgent"><span class="stat-label">Urgentes</span><span class="stat-value">${urgentes}</span></div>
            <div class="stat-box stat-ouvert"><span class="stat-label">Ouvertes</span><span class="stat-value">${ouvertes}</span></div>
            <div class="stat-box stat-cloture"><span class="stat-label">Clôturées</span><span class="stat-value">${cloturees}</span></div>
          </div>
          
          <table class="print-table">
            <thead><tr><th>#</th><th>Filiale</th><th>Description</th><th>Acteur</th><th>Priorité</th><th>État</th><th>Recommandation</th><th>Date saisie</th></tr></thead>
            <tbody>${tableRows}</tbody>
          </table>
          
          <div class="signature-section">
            <div class="row">
              <div class="col-6"><p class="mb-5">Fait à ____________________, le ________________</p></div>
              <div class="col-6 text-end"><p>Cachet et signature</p><div class="signature-placeholder"></div></div>
            </div>
          </div>
          
          <div class="print-footer">
            <div class="footer-left"><img src="${this.logoPath}" alt="Logo" class="footer-logo" onerror="this.style.display='none'"><span class="footer-text">Document officiel</span></div>
            <div class="footer-center"><p>Généré le ${new Date().toLocaleDateString('fr-FR')} par le système de gestion</p></div>
            <div class="footer-right"><p class="page-count">Page 1 / 1</p></div>
          </div>
        </div>
      </body>
      </html>
    `;
  }

  private genererResumeFiltresPourImpression(): string {
    const filters = this.filtreForm.value;
    const activeFilters: string[] = [];

    if (filters.filiale) {
      const filiale = this.filiales.find(f => f.publicId === filters.filiale);
      activeFilters.push(`<li>Filiale: ${filiale?.nom || filters.filiale}</li>`);
    }
    if (filters.description) {
      activeFilters.push(`<li>Description contient: "${filters.description}"</li>`);
    }
    if (filters.priorite) {
      activeFilters.push(`<li>Priorité: ${filters.priorite === 'URGENT' ? 'Urgent' : 'Non urgent'}</li>`);
    }
    if (filters.etat) {
      activeFilters.push(`<li>État: ${filters.etat === 'OUVERT' ? 'Ouvert' : 'Clôturé'}</li>`);
    }
    if (filters.dateSaisieDebut) {
      activeFilters.push(`<li>Date saisie du: ${filters.dateSaisieDebut}</li>`);
    }
    if (filters.dateSaisieFin) {
      activeFilters.push(`<li>Date saisie au: ${filters.dateSaisieFin}</li>`);
    }
    if (filters.acteurId) {
      const acteur = this.acteurs.find(a => a.publicId === filters.acteurId);
      activeFilters.push(`<li>Acteur: ${acteur?.libelle || filters.acteurId}</li>`);
    }
    if (filters.statutsId) {
      const statut = this.statutsList.find(s => s.publicId === filters.statutsId);
      activeFilters.push(`<li>Statut: ${statut?.libelle || filters.statutsId}</li>`);
    }

    if (activeFilters.length === 0) {
      return '<li>Aucun filtre appliqué - Affichage de toutes les urgences</li>';
    }

    return activeFilters.join('');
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
        max-width: 1400px;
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
      
      .badge-urgent {
        background-color: #dc3545;
        color: white;
      }
      
      .badge-normal {
        background-color: #28a745;
        color: white;
      }
      
      .badge-ouvert {
        background-color: #ffc107;
        color: #333;
      }
      
      .badge-cloture {
        background-color: #6c757d;
        color: white;
      }
      
      .badge-filiale {
        background-color: #17a2b8;
        color: white;
      }
      
      .badge-recommandation {
        background-color: #6610f2;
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
      
      .urgence-display {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      
      .urgence-icon {
        color: #007bff;
        font-size: 1.2em;
      }
      
      .urgence-name {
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
      
      .stat-urgent {
        background: linear-gradient(135deg, #dc3545 0%, #bd2130 100%);
      }
      
      .stat-ouvert {
        background: linear-gradient(135deg, #ffc107 0%, #e0a800 100%);
      }
      
      .stat-cloture {
        background: linear-gradient(135deg, #6c757d 0%, #5a6268 100%);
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
      
      .filters-summary {
        background-color: #f5f5f5;
        padding: 15px;
        border-radius: 5px;
        margin-bottom: 20px;
        border-left: 4px solid #17a2b8;
      }
      
      .filters-summary h3 {
        margin-top: 0;
        margin-bottom: 10px;
        font-size: 16px;
        color: #333;
      }
      
      .filters-summary ul {
        margin: 0;
        padding-left: 20px;
        color: #666;
      }
      
      .legend-section {
        margin-top: 30px;
        padding: 15px;
        background-color: #f8f9fa;
        border-radius: 5px;
      }
      
      .legend-section h4 {
        margin-top: 0;
        margin-bottom: 10px;
        font-size: 14px;
        color: #333;
      }
      
      .legend-items {
        display: flex;
        flex-wrap: wrap;
        gap: 20px;
      }
      
      .legend-item {
        display: flex;
        align-items: center;
        gap: 8px;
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
        
        .filters-summary {
          border-left-color: black;
        }
        
        .header-with-logo {
          background: none !important;
          border: 1px solid #ddd;
        }
      }
    `;
  }
}