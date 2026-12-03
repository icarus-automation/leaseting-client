import { kitChatHeading } from './kit-heading.util';

describe('kitChatHeading', () => {
  it('asks where to start in the morning', () => {
    expect(kitChatHeading(5)).toBe('Where to first today?');
    expect(kitChatHeading(11)).toBe('Where to first today?');
  });

  it('asks what is next in the afternoon', () => {
    expect(kitChatHeading(12)).toBe("What's next on your rounds?");
    expect(kitChatHeading(17)).toBe("What's next on your rounds?");
  });

  it('asks what is left before locking up, in the evening and through the night', () => {
    expect(kitChatHeading(18)).toBe("What's left before lock-up?");
    expect(kitChatHeading(23)).toBe("What's left before lock-up?");
    expect(kitChatHeading(0)).toBe("What's left before lock-up?");
    expect(kitChatHeading(4)).toBe("What's left before lock-up?");
  });

  it('stays short enough for one line on a phone', () => {
    for (let hour = 0; hour < 24; hour++) expect(kitChatHeading(hour).length).toBeLessThanOrEqual(28);
  });
});
