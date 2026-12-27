let previewConstraints = false;
let previewMetadata = false;

export function setPreviewConstraints(show: boolean): void {
  previewConstraints = show;
}

export function getPreviewConstraints(): boolean {
  return previewConstraints;
}

export function setPreviewMetadata(show: boolean): void {
  previewMetadata = show;
}

export function getPreviewMetadata(): boolean {
  return previewMetadata;
}

let previewTopPackage = true;

/** Preview checkbox. Markdown fences leave this true, so a fence always draws every package. */
export function setPreviewTopPackage(show: boolean): void {
  previewTopPackage = show;
}

export function getPreviewTopPackage(): boolean {
  return previewTopPackage;
}
