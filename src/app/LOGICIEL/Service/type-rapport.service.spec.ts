import { TestBed } from '@angular/core/testing';

import { TypeRapportService } from './type-rapport.service';

describe('TypeRapportService', () => {
  let service: TypeRapportService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(TypeRapportService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
