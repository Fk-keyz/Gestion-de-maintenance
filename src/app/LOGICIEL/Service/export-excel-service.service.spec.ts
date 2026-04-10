import { TestBed } from '@angular/core/testing';

import { ExportExcelServiceService } from './export-excel-service.service';

describe('ExportExcelServiceService', () => {
  let service: ExportExcelServiceService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(ExportExcelServiceService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
