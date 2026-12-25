import { hasEveryWord, searchList, searchOrderedList, searchPlates } from './text-search.util';

const asTyped = (text: string) => text;
const find = (items: string[], query: string) => searchList(items, query, asTyped);

describe('searchList', () => {
  const names = ['Paulo Pasiliao', 'Maria de la Cruz', 'Juan Santos', 'Bea Santo', 'Jose Santiago', 'Marilou Peña', 'Lot A-101'];

  it.each([
    ['a missing letter', 'pasilao', 'Paulo Pasiliao'],
    ['an extra letter', 'pasilliao', 'Paulo Pasiliao'],
    ['a changed letter', 'basiliao', 'Paulo Pasiliao'],
    ['two swapped letters', 'santaigo', 'Jose Santiago'],
    ['a swap in a short word', 'curz', 'Maria de la Cruz'],
    ['a typo while still typing', 'santiga', 'Jose Santiago'],
    ['a missing space', 'delacruz', 'Maria de la Cruz'],
    ['a missing space and a typo', 'delacrux', 'Maria de la Cruz'],
    ['a missing hyphen', 'a101', 'Lot A-101'],
    ['a missing accent', 'pena', 'Marilou Peña'],
  ])('forgives %s', (_, query, expected) => {
    expect(find(names, query)).toEqual([expected]);
  });

  it('lists what matches as typed before what is a typo away', () => {
    expect(find(['Bea Santo', 'Juan Santos', 'Ana Santos'], 'santos')).toEqual(['Juan Santos', 'Ana Santos', 'Bea Santo']);
  });

  it('needs every word, in any order', () => {
    expect(find(names, 'cruz maria')).toEqual(['Maria de la Cruz']);
    expect(find(names, 'curz maira')).toEqual(['Maria de la Cruz']);
    expect(find(names, 'cruz juan')).toEqual([]);
  });

  it('keeps short words and numbers to what was typed', () => {
    expect(find(['Ana', 'Ann', 'Amy'], 'ana')).toEqual(['Ana']);
    expect(find(['Unit 1012', 'Unit 1013'], '1012')).toEqual(['Unit 1012']);
    expect(find(['Santiago', 'San Jose', 'Dantes'], 'santos')).toEqual([]);
    expect(find(['Cruz'], 'druz')).toEqual([]);
  });

  it('returns every item, in order, for a blank query', () => {
    expect(find(names, '  ')).toEqual(names);
  });

  it('forgives typos only in the narrower text when one is given', () => {
    const roles = [{ name: 'Night clerk', about: 'Front desk' }, { name: 'Desk lead', about: '' }];
    const search = (query: string) =>
      searchList(roles, query, (role) => `${role.name} ${role.about}`, (role) => role.name).map((role) => role.name);

    expect(search('desk')).toEqual(['Night clerk', 'Desk lead']);
    expect(search('desl')).toEqual(['Desk lead']);
  });
});

describe('searchOrderedList', () => {
  it('shows close matches only when nothing matches as typed', () => {
    const titles = ['Santo bill', 'Santos bill'];
    expect(searchOrderedList(titles, 'santos', asTyped)).toEqual(['Santos bill']);
    expect(searchOrderedList(titles, 'satnos', asTyped)).toEqual(['Santos bill']);
    expect(searchOrderedList(titles, 'santoz', asTyped)).toEqual(titles);
  });
});

describe('searchPlates', () => {
  const plates = ['ABC 1234', 'ABC-1235', 'XYZ 987', 'NBC 1234'];
  const search = (query: string) => searchPlates(plates, query, asTyped);

  it.each(['ABC1234', 'abc 1234', 'ABC-1234', ' a b c 1 2 3 4 '])('ignores the spacing, hyphens and case of "%s"', (query) => {
    expect(search(query)).toEqual(['ABC 1234']);
  });

  it('finds part of a plate across its space', () => {
    expect(search('c12')).toEqual(['ABC 1234', 'ABC-1235', 'NBC 1234']);
  });

  it('forgives one misread or swapped character when no plate matches as typed', () => {
    expect(search('AVC1234')).toEqual(['ABC 1234']);
    expect(search('ABC1243')).toEqual(['ABC 1234']);
    expect(search('XYZ997')).toEqual(['XYZ 987']);
  });

  it('finds nothing for a short or unrelated plate, and everything for a blank one', () => {
    expect(search('ABD1')).toEqual([]);
    expect(search('ZZZ9999')).toEqual([]);
    expect(search(' - ')).toEqual(plates);
  });
});

describe('hasEveryWord', () => {
  it('reads words whatever their case, accents and order, and forgives no typo', () => {
    expect(hasEveryWord('Marilou Peña', 'pena MARI')).toBe(true);
    expect(hasEveryWord('Marilou Peña', 'penia')).toBe(false);
  });
});
