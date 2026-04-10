import { Injectable } from '@angular/core';

@Injectable({
  providedIn: 'root'
})
export class AlertService {
  alerts$: any;
  removeAlert: any;
  error: any;
  warning: any;
  info: any;
  success: any;

  constructor() { }
}
