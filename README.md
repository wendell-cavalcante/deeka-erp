# PAPA Automação (Electron + Vite + React + TS + Tailwind)

## 1. Instalação (Windows)

```bash
npx create-electron-app@latest my-new-app --template=vite-typescript
cd my-new-app

# runtime
npm i react react-dom unpdf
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

## 4. Arquivos aceitos

- **Excel** (`.xlsx`, `.xlsm`, `.xlsb`, `.xls`): código na coluna C e quantidade na K (abas com FRUT/HORT no nome: coluna L), a partir da linha 4.
- **PDF** (vendas e retornos): cada linha de item começa com *Código Interno, Loja, Código Loja*. O código digitado é o **Código Loja** e a quantidade é o **Pedido** (o app usa a *Data Validade* como referência, então funciona com PDFs com ou sem as colunas de Venda / NF VENDA).

## 5. Proteção contra travadas do NotWin

Ajustes no topo de `src/automation.ts` (seção "Proteção contra travadas"):
- O app espera o NotWin responder antes de cada tecla e confere no print da tela se a seta realmente moveu o cursor (repete a tecla se ela se perder; se não der, pausa).
- `VERIFY_MOVES = false` desliga a conferência do movimento (fica mais rápido, mas só espera o NotWin responder).
- `MAX_FREEZE_MS` é quanto tempo o NotWin pode ficar sem responder antes de pausar a automação.
- A digitação usa o teclado "de verdade" (sem SendKeys) e o Num Lock é devolvido ao estado original.
