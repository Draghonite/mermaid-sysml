import { afterEach, describe, expect, it } from 'vitest';
import {
  getPreviewConstraints,
  getPreviewMetadata,
  setPreviewConstraints,
  setPreviewMetadata,
} from '../src/detailOptions.js';

describe('detailOptions', () => {
  afterEach(() => {
    setPreviewConstraints(false);
    setPreviewMetadata(false);
  });

  it('gets and sets preview constraints state', () => {
    expect(getPreviewConstraints()).toBe(false);
    setPreviewConstraints(true);
    expect(getPreviewConstraints()).toBe(true);
    setPreviewConstraints(false);
    expect(getPreviewConstraints()).toBe(false);
  });

  it('gets and sets preview metadata state', () => {
    expect(getPreviewMetadata()).toBe(false);
    setPreviewMetadata(true);
    expect(getPreviewMetadata()).toBe(true);
    setPreviewMetadata(false);
    expect(getPreviewMetadata()).toBe(false);
  });
});
