# PAPA Automação (Electron + Vite + React + TS + Tailwind)

## 1. Instalação (Windows)

```bash
npx create-electron-app@latest my-new-app --template=vite-typescript
cd my-new-app

# runtime
npm i react react-dom
npm i https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz   # SheetJS oficial (a versão do npm está desatualizada)

# dev
npm i -D @types/react @types/react-dom tailwindcss@3 postcss autoprefixer
```

## 2. Ajustes no template

1. Copie os arquivos desta pasta por cima do projeto (`tailwind.config.js`, `postcss.config.js`, `src/*`).
2. **Apague** `src/renderer.ts` (substituído por `src/renderer.tsx`).
3. Em `index.html`, troque o script para:
   `<script type="module" src="/src/renderer.tsx"></script>`
4. Em `tsconfig.json`, em `compilerOptions`, adicione: `"jsx": "react-jsx"`.
5. Rode: `npm start`

O Vite já transpila JSX via esbuild usando o `tsconfig`; o PostCSS/Tailwind é detectado automaticamente pelo `postcss.config.js`.

## 3. Digitação no NotWin

Sem dependências nativas: um processo PowerShell persistente (`WScript.Shell` → `AppActivate` + `SendKeys`) recebe os comandos, então não há compilação C++. Funciona somente no Windows.
Ajuste os tempos em `src/automation.ts` (constantes `DELAY_*`).
