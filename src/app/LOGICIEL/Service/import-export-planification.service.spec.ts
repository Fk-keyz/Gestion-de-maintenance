import { TestBed } from '@angular/core/testing';

import { ImportExportPlanificationService } from './import-export-planification.service';

describe('ImportExportPlanificationService', () => {
  let service: ImportExportPlanificationService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(ImportExportPlanificationService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
