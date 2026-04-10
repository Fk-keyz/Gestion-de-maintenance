import { TestBed } from '@angular/core/testing';

import { ValidPrestationService } from './valid-prestation.service';

describe('ValidPrestationService', () => {
  let service: ValidPrestationService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(ValidPrestationService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
