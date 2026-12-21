import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MessageService } from 'primeng/api';

import { AppToast } from './toast';

describe('AppToast', () => {
  let fixture: ComponentFixture<AppToast>;
  let messages: MessageService;

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [MessageService] });
    messages = TestBed.inject(MessageService);
    fixture = TestBed.createComponent(AppToast);
    await fixture.whenStable();
  });

  afterEach(() => fixture.destroy());

  function host(): HTMLElement {
    return fixture.nativeElement.querySelector('p-toast');
  }

  async function shown(): Promise<string[]> {
    await fixture.whenStable();
    return Array.from(host().querySelectorAll<HTMLElement>('.p-toast-summary')).map((node) => node.textContent!.trim());
  }

  it('stacks toasts at the bottom center', () => {
    expect(host().classList).toContain('p-toast-bottom-center');
  });

  it('drops a message identical to one still on screen', async () => {
    messages.add({ severity: 'success', summary: 'Bill created' });
    messages.add({ severity: 'success', summary: 'Bill created' });

    expect(await shown()).toEqual(['Bill created']);
  });

  it('still shows a different message beside it', async () => {
    messages.add({ severity: 'success', summary: 'Bill created' });
    messages.add({ severity: 'success', summary: 'Payment recorded' });

    expect(await shown()).toEqual(['Bill created', 'Payment recorded']);
  });
});
