# 🔐 envguard

**1-second `.env.example` vs. codebase environment-variable contract checker for TypeScript, JavaScript, Python, and Go — catches missing keys, orphaned vars, and accidentally leaked secrets.**

[![CI](https://github.com/farryq/envguard/actions/workflows/ci.yml/badge.svg)](https://github.com/farryq/envguard/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node >= 20](https://img.shields.io/badge/Node-%3E%3D20-339933?logo=node.js&logoColor=white)](https://nodejs.org)

## Quick Start

```bash
# Preview immediately with built-in demo findings
npx @farryq/envguard --demo

# Audit current repository & fail CI if keys are missing or secrets leaked
npx @farryq/envguard . --strict

# Auto-append all missing referenced env vars into .env.example with safe placeholders
npx @farryq/envguard . --sync
```

## License

[MIT](LICENSE) © 2026 envguard contributors
