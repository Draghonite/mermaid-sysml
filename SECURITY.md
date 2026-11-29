# Security Policy

## Supported Versions

| Version | Supported          |
| ------- | ------------------ |
| 0.1.x   | :white_check_mark: |

## Security Model

`mermaid-sysml` parses SysML v2 text into an SVG diagram using D3 and ELK.

* **DOM Rendering:** Diagram text, labels, and documentation strings are inserted via D3 `.text(...)` and DOM text nodes rather than raw HTML interpolation.
* **Mermaid Sandbox:** When embedding diagrams in untrusted environments, configure Mermaid with `securityLevel: 'strict'` (or `'sandbox'`).

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities.

Instead, report vulnerabilities privately through [GitHub Private Vulnerability Reporting](https://github.com/Draghonite/mermaid-sysml/security/advisories/new). Include:

1. A description of the issue and potential impact (for example, SVG/HTML injection or denial of service via malformed input).
2. A minimal SysML diagram snippet or reproduction steps.
3. The version of `mermaid-sysml` and `mermaid` affected.

You can expect an acknowledgment within 72 hours and a status update once the issue is reproduced and patched.
