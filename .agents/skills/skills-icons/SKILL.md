---
name: skills-icons
description: >-
  Generate and embed customizable tech stack icon strips and badges into GitHub
  READMEs, profile pages, and documentation using the Skills Icons API or local SVG icons.
  Use when the user wants to add tech stack badges, display programming language or framework
  icons, configure icon strips (perline, radius, dark/light theme), or find available skill icons.
---

# Skills Icons Skill

Use this skill to embed clean, customizable tech stack icon strips into project READMEs, personal GitHub profiles, or markdown documentation using the `skills-icons` engine.

## Quick Start (Hosted API)

Embed icons directly into markdown without any local setup:

```markdown
[![Skills](https://skills.syvixor.com/api/icons?i=ts,reactjs,nodejs,postgres,docker)](https://skills.syvixor.com)
```

Alternatively, use HTML for custom alignment:

```html
<p align="center">
  <a href="https://skills.syvixor.com">
    <img src="https://skills.syvixor.com/api/icons?i=ts,reactjs,nextjs,tailwind,postgres,docker&perline=6&radius=40" alt="Tech Stack" />
  </a>
</p>
```

---

## Configuration Options

| Parameter | Type | Required | Default | Description |
| :--- | :--- | :--- | :--- | :--- |
| `i` | string | **Yes** | — | Comma-separated list of icon identifiers (e.g. `ts,reactjs,nodejs,docker`) |
| `perline` | number | No | `15` | Maximum number of icons to display per row |
| `radius` | number | No | `40` | Corner radius for the icons (allowed value: `25` to `85`) |

### Automatic Theme Adaptation
The rendered SVG badges automatically detect system / GitHub theme preferences (dark 🌙 vs light ☀️) using `prefers-color-scheme` CSS media queries without needing manual parameters.

---

## Finding Available Icons

Over 1,000+ technology icons are available.

1. **Search icon keys via helper script:**
   ```bash
   .agents/skills/skills-icons/scripts/search-icon.sh <name>
   ```
   *Example:* `.agents/skills/skills-icons/scripts/search-icon.sh react` returns `reactjs`, `reactnative`, `reactquery`, `reactrouter`, etc.

2. **Browse full list:**
   Check the reference list in [available-icons.txt](./references/available-icons.txt).

3. **Online URL Builder:**
   Visit [https://builder.syvixor.com](https://builder.syvixor.com) to visually explore and preview icons.

---

## Self-Hosted / Local Instance

The source repository is located in `tools/skills-icons/`.

### Development Server:
```bash
cd tools/skills-icons
pnpm install   # or npm install
pnpm dev       # runs on port 3000
```

### Docker:
```bash
cd tools/skills-icons
docker build -t skills-icons .
docker run -p 3000:3000 skills-icons
```
When running locally or self-hosting, replace `https://skills.syvixor.com` with `http://localhost:3000` or your deployment URL.
