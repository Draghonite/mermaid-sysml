let previewDocumentation = false;

/** Preview checkbox. Markdown fences leave this false and use the `docs` directive. */
export function setPreviewDocumentation(show: boolean): void {
  previewDocumentation = show;
}

export function getPreviewDocumentation(): boolean {
  return previewDocumentation;
}
