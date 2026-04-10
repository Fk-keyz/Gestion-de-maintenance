import { TestBed } from '@angular/core/testing';

import { CloTypeService } from './clo-type.service';

describe('CloTypeService', () => {
  let service: CloTypeService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(CloTypeService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
