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
