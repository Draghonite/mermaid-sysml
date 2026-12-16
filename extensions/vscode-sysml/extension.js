import fs from 'node:fs';
import path from 'node:path';
import { Buffer } from 'node:buffer';
import { clearTimeout, setTimeout } from 'node:timers';
import * as vscode from 'vscode';
import { suggestFileSymbols } from './completions.js';
import { isSysmlSource, sysmlFenceHtml } from './fence.js';

/** @type {Map<string, vscode.WebviewPanel>} */
const panelsByUri = new Map();

function getNonce() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  for (let i = 0; i < 32; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

/**
 * @param {vscode.Webview} webview
 * @param {vscode.Uri} extensionUri
 */
function buildWebviewHtml(webview, extensionUri) {
  const mermaidUri = webview.asWebviewUri(
    vscode.Uri.joinPath(extensionUri, 'media', 'mermaid.min.js')
  );
  const scriptUri = webview.asWebviewUri(
    vscode.Uri.joinPath(extensionUri, 'media', 'preview.js')
  );
  const styleUri = webview.asWebviewUri(
    vscode.Uri.joinPath(extensionUri, 'preview.css')
  );
  const nonce = getNonce();

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta
    http-equiv="Content-Security-Policy"
    content="default-src 'none'; style-src ${webview.cspSource} 'unsafe-inline'; img-src ${webview.cspSource} data:; script-src 'nonce-${nonce}';"
  />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>SysML Preview</title>
  <link rel="stylesheet" href="${styleUri}" />
  <style>
    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      background-color: #ffffff;
      color: #1f2328;
      font-family: var(--vscode-font-family, system-ui, sans-serif);
      overflow: hidden;
    }
    #sysml-toolbar {
      position: fixed;
      top: 10px;
      right: 14px;
      z-index: 100;
      display: flex;
      align-items: center;
      gap: 4px;
      padding: 4px 6px;
      background: rgba(255, 255, 255, 0.92);
      border: 1px solid #d0d7de;
      border-radius: 6px;
      box-shadow: 0 2px 6px rgba(0, 0, 0, 0.08);
      user-select: none;
    }
    #sysml-error-banner {
      position: fixed;
      bottom: 12px;
      left: 14px;
      right: 14px;
      z-index: 100;
      display: none;
      padding: 8px 12px;
      background: #fff8f8;
      color: #cf222e;
      border: 1px solid #ff8182;
      border-radius: 6px;
      font-family: var(--vscode-editor-font-family, monospace);
      font-size: 12px;
      white-space: pre-wrap;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.12);
    }
    #sysml-error-banner.visible {
      display: block;
    }
    #sysml-preview-root.stale svg {
      opacity: 0.55;
      transition: opacity 0.15s ease;
    }
    #sysml-toolbar button {
      border: 1px solid #d0d7de;
      background: #f6f8fa;
      color: #1f2328;
      border-radius: 4px;
      padding: 2px 8px;
      font-size: 12px;
      line-height: 18px;
      cursor: pointer;
    }
    #sysml-toolbar button:hover {
      background: #eaeef2;
    }
    #sysml-toolbar button:disabled {
      opacity: 0.45;
      cursor: default;
    }
    #sysml-toolbar-sep {
      width: 1px;
      align-self: stretch;
      margin: 2px 4px;
      background: #d0d7de;
    }
    #sysml-zoom-label {
      min-width: 44px;
      text-align: center;
      font-size: 12px;
      font-variant-numeric: tabular-nums;
      color: #57606a;
    }
    #sysml-viewport {
      width: 100%;
      height: 100%;
      overflow: auto;
      cursor: grab;
    }
    #sysml-viewport.dragging {
      cursor: grabbing;
    }
    #sysml-preview-root {
      display: flex;
      justify-content: flex-start;
      align-items: flex-start;
      padding: 44px 24px 24px 24px;
      width: max-content;
      min-width: 100%;
      min-height: 100%;
      box-sizing: border-box;
    }
    #sysml-preview-root svg {
      display: block;
      margin: 0 auto;
    }
  </style>
</head>
<body>
  <div id="sysml-toolbar" role="toolbar" aria-label="Diagram controls">
    <button id="sysml-zoom-out" title="Zoom Out (-)">−</button>
    <span id="sysml-zoom-label">Fit</span>
    <button id="sysml-zoom-in" title="Zoom In (+)">+</button>
    <button id="sysml-zoom-reset" title="Actual Size (100%)">100%</button>
    <button id="sysml-zoom-fit" title="Fit to Window">Fit</button>
    <span id="sysml-toolbar-sep" aria-hidden="true"></span>
    <button id="sysml-export-svg" type="button" title="Export SVG" disabled>SVG</button>
    <button id="sysml-export-png" type="button" title="Export PNG" disabled>PNG</button>
    <button id="sysml-export-jpg" type="button" title="Export JPG" disabled>JPG</button>
  </div>
  <div id="sysml-error-banner" role="status" aria-live="polite"></div>
  <div id="sysml-viewport">
    <div id="sysml-preview-root"></div>
  </div>
  <script nonce="${nonce}" src="${mermaidUri}"></script>
  <script nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>`;
}

/**
 * Finds the active or open Markdown document path even when focus is on the preview webview.
 * @param {any} env
 * @returns {string | undefined}
 */
function findMarkdownFilePath(env) {
  if (env?.currentDocument?.fsPath) {
    return env.currentDocument.fsPath;
  }

  const activeDoc = vscode.window.activeTextEditor?.document;
  if (activeDoc && activeDoc.languageId === 'markdown') {
    return activeDoc.uri.fsPath;
  }

  const visibleMd = vscode.window.visibleTextEditors.find(
    (editor) => editor.document.languageId === 'markdown'
  );
  if (visibleMd) {
    return visibleMd.document.uri.fsPath;
  }

  const openMd = vscode.workspace.textDocuments.find(
    (doc) => doc.languageId === 'markdown' && !doc.isUntitled
  );
  return openMd?.uri.fsPath;
}

/**
 * Expands `%% include: ./relative/path.sysml` directives relative to the Markdown file.
 * @param {string} code
 * @param {string | undefined} mdFilePath
 */
function resolveIncludes(code, mdFilePath) {
  if (!mdFilePath || !/%%\s*include:/i.test(code)) {
    return code;
  }
  const baseDir = path.dirname(mdFilePath);
  return code.replace(/^([ \t]*)%%\s*include:\s*(.+?)\s*$/gim, (match, indent, relPath) => {
    const resolved = path.resolve(baseDir, relPath.trim());
    try {
      const content = fs.readFileSync(resolved, 'utf8').trimEnd();
      return indent
        ? content
            .split('\n')
            .map((line) => (line ? indent + line : line))
            .join('\n')
        : content;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return `${indent}// [include error: ${relPath.trim()} -> ${msg}]`;
    }
  });
}

/**
 * @param {vscode.Uri} sourceUri
 * @param {string} format
 * @param {string} payload
 */
async function saveDiagramExport(sourceUri, format, payload) {
  const base = path.basename(sourceUri.fsPath, path.extname(sourceUri.fsPath));
  const extension = format === 'jpg' ? 'jpg' : format;
  const filters =
    format === 'svg'
      ? { SVG: ['svg'] }
      : format === 'png'
        ? { PNG: ['png'] }
        : { JPEG: ['jpg', 'jpeg'] };
  const target = await vscode.window.showSaveDialog({
    defaultUri: vscode.Uri.file(path.join(path.dirname(sourceUri.fsPath), `${base}.${extension}`)),
    filters,
  });
  if (!target) {
    return;
  }
  const bytes = format === 'svg' ? Buffer.from(payload, 'utf8') : Buffer.from(payload, 'base64');
  await vscode.workspace.fs.writeFile(target, bytes);
}

/**
 * @param {vscode.WebviewPanel} panel
 * @param {vscode.TextDocument} document
 */
function postDocumentToPanel(panel, document) {
  void panel.webview.postMessage({
    type: 'render',
    code: document.getText(),
  });
}

/**
 * @param {vscode.ExtensionContext} context
 */
export function activate(context) {
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let updateTimer;
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let mdRefreshTimer;

  const previewCommand = vscode.commands.registerCommand(
    'sysml.previewToSide',
    async (uri) => {
      const targetUri = uri ?? vscode.window.activeTextEditor?.document.uri;
      if (!targetUri) {
        return;
      }

      const key = targetUri.toString();
      const existing = panelsByUri.get(key);
      if (existing) {
        existing.reveal(vscode.ViewColumn.Beside, true);
        const doc = await vscode.workspace.openTextDocument(targetUri);
        postDocumentToPanel(existing, doc);
        return;
      }

      const fileName = path.basename(targetUri.fsPath);
      const panel = vscode.window.createWebviewPanel(
        'sysmlPreview',
        `Preview ${fileName}`,
        { viewColumn: vscode.ViewColumn.Beside, preserveFocus: true },
        {
          enableScripts: true,
          retainContextWhenHidden: true,
          localResourceRoots: [
            vscode.Uri.joinPath(context.extensionUri, 'media'),
            context.extensionUri,
          ],
        }
      );

      panelsByUri.set(key, panel);

      panel.webview.onDidReceiveMessage(async (msg) => {
        if (msg && msg.type === 'ready') {
          const doc = await vscode.workspace.openTextDocument(targetUri);
          postDocumentToPanel(panel, doc);
          return;
        }
        if (
          msg &&
          msg.type === 'export' &&
          (msg.format === 'svg' || msg.format === 'png' || msg.format === 'jpg') &&
          typeof msg.data === 'string' &&
          msg.data.length > 0
        ) {
          try {
            await saveDiagramExport(targetUri, msg.format, msg.data);
          } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            void vscode.window.showErrorMessage(`Could not export the diagram: ${message}`);
          }
        }
      });

      panel.onDidDispose(() => {
        panelsByUri.delete(key);
      });

      panel.webview.html = buildWebviewHtml(panel.webview, context.extensionUri);
      const initialDoc = await vscode.workspace.openTextDocument(targetUri);
      postDocumentToPanel(panel, initialDoc);
    }
  );

  const changeDocSub = vscode.workspace.onDidChangeTextDocument((event) => {
    const panel = panelsByUri.get(event.document.uri.toString());
    if (!panel) {
      return;
    }

    if (updateTimer) {
      clearTimeout(updateTimer);
    }
    updateTimer = setTimeout(() => {
      postDocumentToPanel(panel, event.document);
    }, 200);
  });

  const sysmlIncludeSub = vscode.workspace.onDidChangeTextDocument((event) => {
    if (
      event.document.languageId !== 'sysml' &&
      !event.document.uri.fsPath.endsWith('.sysml')
    ) {
      return;
    }
    const hasOpenMarkdown = vscode.workspace.textDocuments.some(
      (doc) => doc.languageId === 'markdown'
    );
    if (!hasOpenMarkdown) {
      return;
    }
    if (mdRefreshTimer) {
      clearTimeout(mdRefreshTimer);
    }
    mdRefreshTimer = setTimeout(() => {
      void vscode.commands.executeCommand('markdown.preview.refresh');
    }, 250);
  });

  const completionProvider = vscode.languages.registerCompletionItemProvider('sysml', {
    provideCompletionItems(document, position, _token, context) {
      const suggestion = suggestFileSymbols(document.getText(), document.offsetAt(position));
      if (!suggestion) {
        return [];
      }
      const invoked = context.triggerKind === vscode.CompletionTriggerKind.Invoke;
      if (suggestion.prefix.length === 0 && !invoked) {
        return [];
      }
      const range = new vscode.Range(
        document.positionAt(suggestion.replaceStart),
        document.positionAt(suggestion.replaceEnd),
      );
      return suggestion.names.map((name) => {
        const item = new vscode.CompletionItem(name, vscode.CompletionItemKind.Variable);
        item.range = range;
        return item;
      });
    },
  });

  context.subscriptions.push(previewCommand, changeDocSub, sysmlIncludeSub, completionProvider);

  return {
    extendMarkdownIt(md) {
      const previous = md.renderer.rules.fence;
      md.renderer.rules.fence = (tokens, idx, options, env, self) => {
        const token = tokens[idx];
        const lang = String(token.info ?? '')
          .trim()
          .split(/\s+/)[0] ?? '';
        const rawCode = token.content ?? '';
        const code = resolveIncludes(rawCode, findMarkdownFilePath(env));
        if (/^mermaid$/i.test(lang) && isSysmlSource(code)) {
          return sysmlFenceHtml(code);
        }
        if (previous) {
          return previous(tokens, idx, options, env, self);
        }
        return self.renderToken(tokens, idx, options);
      };
      return md;
    },
  };
}

export function deactivate() {
  panelsByUri.clear();
}
