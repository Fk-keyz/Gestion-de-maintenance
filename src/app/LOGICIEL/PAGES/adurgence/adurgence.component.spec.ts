import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ADurgenceComponent } from './adurgence.component';

describe('ADurgenceComponent', () => {
  let component: ADurgenceComponent;
  let fixture: ComponentFixture<ADurgenceComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ADurgenceComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ADurgenceComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
