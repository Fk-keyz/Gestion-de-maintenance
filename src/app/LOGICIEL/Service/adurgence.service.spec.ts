import { TestBed } from '@angular/core/testing';

import { ADurgenceService } from './adurgence.service';

describe('ADurgenceService', () => {
  let service: ADurgenceService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(ADurgenceService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
