import { describe, expect, it } from '@jest/globals';

import { splitDescriptionTimestamps } from './descriptionTimestamps';

describe('splitDescriptionTimestamps', () => {
  it('turns chapter lines into timestamps', () => {
    expect(splitDescriptionTimestamps('0:00 Intro\n4:05 Housing\n1:02:33 Q&A')).toEqual([
      { kind: 'timestamp', text: '0:00', seconds: 0 },
      { kind: 'text', text: ' Intro\n' },
      { kind: 'timestamp', text: '4:05', seconds: 245 },
      { kind: 'text', text: ' Housing\n' },
      { kind: 'timestamp', text: '1:02:33', seconds: 3_753 },
      { kind: 'text', text: ' Q&A' },
    ]);
  });

  it('finds timestamps inside sentences', () => {
    expect(splitDescriptionTimestamps('The answer is at 12:30, really.')).toEqual([
      { kind: 'text', text: 'The answer is at ' },
      { kind: 'timestamp', text: '12:30', seconds: 750 },
      { kind: 'text', text: ', really.' },
    ]);
  });

  it.each(['Rated 9:75', 'Ratio 3:4', 'Code 10:30:45:12'])('leaves %p as text', (description) => {
    expect(splitDescriptionTimestamps(description)).toEqual([
      { kind: 'text', text: description },
    ]);
  });

  it('returns nothing for an empty description', () => {
    expect(splitDescriptionTimestamps('')).toEqual([]);
  });
});
