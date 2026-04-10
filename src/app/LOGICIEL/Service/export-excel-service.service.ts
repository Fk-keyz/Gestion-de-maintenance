import { Injectable } from '@angular/core';
import { Prestation, Observation, RapportDisplay } from '../Model/prestation';
import * as XLSX from 'xlsx';


@Injectable({
  providedIn: 'root'
})
export class ExportExcelService {

  // Palette de couleurs professionnelle
  private colors = {
    primary: '4472C4',      // Bleu principal pour en-têtes
    primaryLight: 'B8CCE4',  // Bleu clair pour alternance
    secondary: '70AD47',     // Vert pour succès
    accent1: 'ED7D31',       // Orange pour rapports
    accent2: 'FFC000',       // Jaune pour observations
    accent3: 'A5A5A5',       // Gris pour informations secondaires
    danger: 'C00000',        // Rouge pour urgent
    success: '00B050',       // Vert pour validé
    info: '5B9BD5',          // Bleu info
    light: 'F2F2F2',         // Gris clair pour fond
    dark: '404040',          // Gris foncé pour texte
    white: 'FFFFFF',         // Blanc
    border: 'D0D0D0',        // Gris pour bordures
    headerFont: 'FFFFFF',    // Blanc pour texte des en-têtes
    alternate1: 'E6F0FF',    // Bleu très clair pour lignes alternées
    alternate2: 'FFF2E6'     // Orange très clair pour lignes alternées
  };

  constructor() { }

  /**
   * Exporte les prestations avec leurs observations et rapports sur UNE SEULE PAGE
   */
  exportPrestationsWithDetails(
    prestations: Prestation[], 
    observations: Observation[],
    rapports: RapportDisplay[]
  ): void {
    
    // Créer les données au format souhaité
    const exportData = this.prepareExportData(prestations, observations, rapports);
    
    // Créer la feuille unique avec styles avancés
    const ws = this.createStyledSheet(exportData);
    
    // Créer le classeur avec une seule feuille
    const wb: XLSX.WorkBook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Prestations');
    
    // Générer le fichier
    const fileName = `prestations_${this.formatDateForFileName(new Date())}.xlsx`;
    XLSX.writeFile(wb, fileName);
  }

  /**
   * Prépare les données au format souhaité
   */
  private prepareExportData(
    prestations: Prestation[],
    observations: Observation[],
    rapports: RapportDisplay[]
  ): any[] {
    
    const exportData: any[] = [];
    
    // Créer des maps pour un accès rapide
    const obsMap = new Map<string, Observation[]>();
    const rappMap = new Map<string, RapportDisplay[]>();
    
    // Grouper les observations par prestation
    observations.forEach(obs => {
      const prestationId = obs.prestation?.publicId;
      if (prestationId) {
        if (!obsMap.has(prestationId)) {
          obsMap.set(prestationId, []);
        }
        obsMap.get(prestationId)!.push(obs);
      }
    });
    
    // Grouper les rapports par prestation
    rapports.forEach(rap => {
      const prestationId = rap.prestation?.publicId;
      if (prestationId) {
        if (!rappMap.has(prestationId)) {
          rappMap.set(prestationId, []);
        }
        rappMap.get(prestationId)!.push(rap);
      }
    });
    
    // Construire les données
    prestations.forEach((prestation, index) => {
      const prestationId = prestation.publicId;
      const prestationObs = prestationId ? obsMap.get(prestationId) || [] : [];
      const prestationRapp = prestationId ? rappMap.get(prestationId) || [] : [];
      
      // Nom du client
      const clientName = prestation.agence?.client?.nom || prestation.clientNom || 'Client inconnu';
      
      // Nom de l'agence
      const agenceName = prestation.agence?.nom || prestation.agence?.libelle || 'Agence inconnue';
      
      // Nom du logiciel (solution)
      const logiciel = prestation.solution?.nom || prestation.solution?.libelle || 'Logiciel inconnu';
      
      // Version et date
      const versionDate = prestation.versionSolution ;
      
      // TYPE PRESTATION
      const typePrestation = prestation.typePrestation?.libelle || 'Type inconnu';
      
      // LIBELLÉ
      const libelle = prestation.libelle || '';
      
      // RÉALISATEUR
      const realisateur = prestation.realisateurs || 'Non assigné';

       const planificateur = prestation.planificateurs || 'Non assigné';

      
      // Dates
      const dateDebut = this.formatDateForExcel(prestation.dateDebut);
      const dateFin = this.formatDateForExcel(prestation.dateFin);
      
      // Nombre de jours
      const nombreJours = prestation.nombreJour || this.calculateDays(prestation.dateDebut, prestation.dateFin);
      
      // Livrable (Rapport) - avec TYPE RAPPORT
      const livrableTexts = prestationRapp.map(rap => {
        const typeRapport = rap.typeRapport?.libelle || 'Rapport';
        const titre = rap.titre || '';
        return titre ? `${typeRapport}` : typeRapport;
      });
      const livrable = livrableTexts.join('; ') || '';
      
      // Observations
      const observationText = prestationObs.map(obs => obs.libelle).join('; ') || '';
      
      // Ajouter la ligne de prestation avec toutes les colonnes
      exportData.push({
        'N°': index + 0,
        'CLIENTS': clientName,
        'AGENCE': agenceName,
        'LOGICIELS': logiciel,
        'Version et date': versionDate,
        'TYPE PRESTATION': typePrestation,
        'LIBELLÉ': libelle,
        'PLANIFICATEUR': planificateur,
        'RÉALISATEUR': realisateur,
        'DATE DEBUT': dateDebut,
        'DATE FIN': dateFin,
        'NOMBRE DE JOURS': nombreJours,
        'Livrable (Rapport)': livrable,
        'OBSERVATIONS': observationText
      });
    });
    
    return exportData;
  }

  /**
   * Crée la feuille Excel avec styles avancés
   */

  private createStyledSheet(data: any[]): XLSX.WorkSheet {
    const ws: XLSX.WorkSheet = XLSX.utils.json_to_sheet(data, { skipHeader: true });
    
    // Définir les en-têtes
    const headers = [
      'N°',
      'CLIENTS',
      'AGENCE',
      'LOGICIELS',
      'VERSION',
      'TYPE ACTIVITE',
      'DESCRIPTION',
      'RESPONSABILITE',
      'RÉALISATEUR',
      'DATE DEBUT',
      'DATE FIN',
      'NOMBRE DE JOURS',
      'LIVRABLE (Rapport)',
      'OBSERVATIONS'
    ];
    
    // Largeurs des colonnes optimisées
    const columnWidths = [
      5,   // N°
      25,  // CLIENTS
      25,  // AGENCE
      25,  // LOGICIELS
      20,  // Version et date
      20,  // TYPE PRESTATION
      50,  // LIBELLÉ
      50,  // PLANIFICATEUR
      20,  // RÉALISATEUR
      12,  // DATE DEBUT
      12,  // DATE FIN
      12,  // NOMBRE DE JOURS
      50,  // Livrable (Rapport)
      50   // OBSERVATIONS
    ];
    
    // Ajouter les en-têtes avec style professionnel
    for (let c = 0; c < headers.length; c++) {
      const cellRef = XLSX.utils.encode_cell({ r: 0, c });
      ws[cellRef] = {
        t: 's',
        v: headers[c],
        s: {
          fill: { fgColor: { rgb: this.colors.primary } },
          font: { 
            bold: true, 
            color: { rgb: this.colors.headerFont }, 
            sz: 12, 
            name: 'Calibri' 
          },
          alignment: { 
            horizontal: 'center', 
            vertical: 'center',
            wrapText: true 
          },
          border: {
            top: { style: 'medium', color: { rgb: this.colors.dark } },
            bottom: { style: 'medium', color: { rgb: this.colors.dark } },
            left: { style: 'thin', color: { rgb: this.colors.border } },
            right: { style: 'thin', color: { rgb: this.colors.border } }
          }
        }
      };
    }
    
    // Styler les lignes de données avec alternance de couleurs
    for (let r = 1; r <= data.length; r++) {
      const rowData = data[r - 1];
      const isAlternate = r % 2 === 0;
      
      for (let c = 0; c < headers.length; c++) {
        const cellRef = XLSX.utils.encode_cell({ r, c });
        if (ws[cellRef]) {
          
          // Style de base
          const baseStyle: any = {
            font: { 
              name: 'Calibri', 
              sz: 10,
              color: { rgb: this.colors.dark }
            },
            alignment: { 
              horizontal: c === 0 ? 'center' : 'left', 
              vertical: 'center',
              wrapText: true 
            },
            border: {
              top: { style: 'thin', color: { rgb: this.colors.border } },
              bottom: { style: 'thin', color: { rgb: this.colors.border } },
              left: { style: 'thin', color: { rgb: this.colors.border } },
              right: { style: 'thin', color: { rgb: this.colors.border } }
            }
          };
          
          // Ajouter la couleur de fond alternée
          if (isAlternate) {
            baseStyle.fill = { fgColor: { rgb: this.colors.light } };
          } else {
            baseStyle.fill = { fgColor: { rgb: this.colors.white } };
          }
          
          ws[cellRef].s = baseStyle;
          
          // Format spécial pour certaines colonnes
          switch(c) {
            case 0: // N°
              ws[cellRef].s.alignment.horizontal = 'center';
              ws[cellRef].s.font.bold = true;
              break;
              
            case 10: // NOMBRE DE JOURS
              ws[cellRef].s.numFmt = '0 "jour(s)"';
              ws[cellRef].s.alignment.horizontal = 'center';
              ws[cellRef].s.font.bold = true;
              
              // Couleur conditionnelle basée sur le nombre de jours
              const jours = rowData['NOMBRE DE JOURS'];
              if (jours > 30) {
                ws[cellRef].s.font.color = { rgb: this.colors.danger };
              } else if (jours > 15) {
                ws[cellRef].s.font.color = { rgb: this.colors.accent1 };
              } else if (jours > 7) {
                ws[cellRef].s.font.color = { rgb: this.colors.accent2 };
              } else {
                ws[cellRef].s.font.color = { rgb: this.colors.success };
              }
              break;
              
            case 11: // Livrable
            case 12: // Observations
              if (ws[cellRef].v && ws[cellRef].v.length > 30) {
                ws[cellRef].s.font.italic = true;
              }
              break;
          }
          
          // Mettre en évidence les cellules vides
          if (!ws[cellRef].v || ws[cellRef].v === '') {
            ws[cellRef].s.font.color = { rgb: this.colors.accent3 };
            ws[cellRef].s.font.italic = true;
          }
        }
      }
    }
    
    // Ajouter une ligne de total si des données existent
    if (data.length > 0) {
      const totalRow = data.length + 1;
      const totalCell = XLSX.utils.encode_cell({ r: totalRow, c: 10 });
      
      // Calculer le total des jours
      const totalJours = data.reduce((sum, row) => sum + (row['NOMBRE DE JOURS'] || 0), 0);
      const moyenneJours = Math.round(totalJours / data.length);
      
      ws[totalCell] = {
        t: 's',
        v: `Total: ${totalJours} jours (moy. ${moyenneJours} jrs)`,
        s: {
          fill: { fgColor: { rgb: this.colors.primaryLight } },
          font: { 
            bold: true, 
            color: { rgb: this.colors.dark }, 
            sz: 10, 
            name: 'Calibri' 
          },
          alignment: { 
            horizontal: 'right', 
            vertical: 'center' 
          },
          border: {
            top: { style: 'medium', color: { rgb: this.colors.primary } },
            bottom: { style: 'medium', color: { rgb: this.colors.primary } },
            left: { style: 'thin', color: { rgb: this.colors.border } },
            right: { style: 'medium', color: { rgb: this.colors.primary } }
          }
        }
      };
      
      // Fusionner les cellules pour le total
      if (!ws['!merges']) ws['!merges'] = [];
      ws['!merges'].push({ s: { r: totalRow, c: 8 }, e: { r: totalRow, c: 10 } });
    }
    
    // Figer la première ligne et les premières colonnes
    ws['!freeze'] = { x: 1, y: 1 }; // Figer la première colonne et la première ligne
    
    // Définir la largeur des colonnes
    ws['!cols'] = columnWidths.map(width => ({ wch: width }));
    
    // Ajouter des filtres automatiques
    ws['!autofilter'] = { ref: `A1:${XLSX.utils.encode_cell({ r: 0, c: headers.length - 1 })}` };
    
    return ws;
  }

  /**
   * Export simplifié (prestations uniquement)
   */
  exportPrestationsOnly(prestations: Prestation[]): void {
    const exportData = this.prepareExportData(prestations, [], []);
    const ws = this.createStyledSheet(exportData);
    
    const wb: XLSX.WorkBook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Prestations');
    
    const fileName = `prestations_${this.formatDateForFileName(new Date())}.xlsx`;
    XLSX.writeFile(wb, fileName);
  }

  // Méthodes utilitaires
  private formatDateForExcel(date: Date | string | undefined): string {
    if (!date) return '';
    try {
      const d = new Date(date);
      if (isNaN(d.getTime())) return '';
      
      return d.toLocaleDateString('fr-FR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
      });
    } catch {
      return '';
    }
  }

  private formatDateForFileName(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    const seconds = String(date.getSeconds()).padStart(2, '0');
    return `${year}${month}${day}_${hours}${minutes}${seconds}`;
  }

  private calculateDays(dateDebut: Date | string | undefined, dateFin?: Date | string): number {
    if (!dateDebut) return 0;
    try {
      const start = new Date(dateDebut);
      const end = dateFin ? new Date(dateFin) : new Date();
      const diffTime = Math.abs(end.getTime() - start.getTime());
      return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    } catch {
      return 0;
    }
  }
}