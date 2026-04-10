import { Injectable } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { BehaviorSubject } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class LanguageService {
  private currentLangSubject = new BehaviorSubject<string>('fr');
  currentLang$ = this.currentLangSubject.asObservable();

  constructor(private translate: TranslateService) {
    // Récupérer la langue sauvegardée
    const savedLang = localStorage.getItem('language') || 'fr';
    this.setLanguage(savedLang);
  }

  setLanguage(lang: string): void {
    this.translate.use(lang);
    this.currentLangSubject.next(lang);
    localStorage.setItem('language', lang);
    document.documentElement.lang = lang;
  }

  getCurrentLanguage(): string {
    return this.currentLangSubject.value;
  }

  toggleLanguage(): void {
    const newLang = this.getCurrentLanguage() === 'fr' ? 'en' : 'fr';
    this.setLanguage(newLang);
  }
}