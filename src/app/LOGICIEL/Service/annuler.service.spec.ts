import { TestBed } from '@angular/core/testing';

import { AnnulerService } from './annuler.service';

describe('AnnulerService', () => {
  let service: AnnulerService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(AnnulerService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
