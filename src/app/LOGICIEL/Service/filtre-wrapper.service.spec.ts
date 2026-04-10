import { TestBed } from '@angular/core/testing';

import { FiltreWrapperService } from './filtre-wrapper.service';

describe('FiltreWrapperService', () => {
  let service: FiltreWrapperService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(FiltreWrapperService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
