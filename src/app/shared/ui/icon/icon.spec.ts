import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { PIcon } from './icon';
import { ICONS, type IconName } from './icon-set';

@Component({ imports: [PIcon], template: `<svg [pIcon]="name()" [size]="14" class="text-muted"></svg>` })
class Host {
  readonly name = signal<IconName>('wallet');
}

describe('PIcon', () => {
  it('draws the icon in the first render, and follows a change of name', async () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const svg: SVGElement = fixture.nativeElement.querySelector('svg');
    const drawn = () => [...svg.querySelectorAll('path')].map((path) => path.getAttribute('d'));

    expect(drawn()).toEqual([ICONS.wallet.nodes[0][1]['d']]);
    expect([svg.getAttribute('width'), svg.getAttribute('height'), svg.getAttribute('aria-hidden')]).toEqual(['14', '14', 'true']);
    expect([...svg.classList]).toEqual(expect.arrayContaining(['p-icon', 'text-muted']));

    fixture.componentInstance.name.set('plus');
    await fixture.whenStable();
    expect(drawn()).toEqual([ICONS.plus.nodes[0][1]['d']]);
  });

  it.each(Object.entries(ICONS))('can draw %s: filled paths on a 20 by 20 grid', (name, icon) => {
    expect(icon.name).toBe(name);
    expect(icon.svg).toMatchObject({ viewBox: '0 0 20 20', fill: 'none' });
    expect(icon.nodes.length).toBeGreaterThan(0);
    for (const [kind, attributes] of icon.nodes) {
      expect(kind).toBe('path');
      expect(Object.keys(attributes).sort()).toEqual(['d', 'fill', 'key']);
      expect(attributes['fill']).toBe('currentColor');
    }
  });
});
