import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AnnulerComponent } from './annuler.component';

describe('AnnulerComponent', () => {
  let component: CloTypeComponent;
  let fixture: ComponentFixture<AnnulerComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CloTypeComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(CloTypeComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
