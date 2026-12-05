# 🎨 Sistema de Cores e Tipografia — Doxologos

Este documento consolida a paleta oficial de marca e os tokens semânticos definidos em `src/index.css` e `tailwind.config.js`.

---

## 🎯 Paleta Oficial Doxologos

### Sistema de 3 Papéis de Cor (Autoridade · Vitalidade · Acolhimento)
- **Verde Petróleo Profundo (`--primary`)**: `#1b3c37` — **Autoridade & Ação Principal** (CTAs primários, títulos principais, blocos âncora escuros e rodapé).
- **Verde Petróleo Hover (`--primary-hover`)**: `#132d29` — estado hover/pressionado de ações primárias.
- **Esmeralda Clínico (`#2d8659` / `#1e6b44`)**: **Vitalidade & Sinais Vivos** (preços, badges `"Disponível Hoje"`, `"10 Testes"`, `"Fazer Teste"`, indicadores online e passos ativos).
- **Areia Dourada / Mineral (`--accent`: `#c9baa3` / `#b89352` / `#8a6523`)**: **Acolhimento Humano & Destaques** (badges `"Novo"`, `"Mais Procurado"`, `"Exclusivo Doxologos"`, selos de sigilo/acolhimento e CTAs sobre fundo escuro).
- **Verde Sálvia (`--primary-light`: `#9bab9b` / `--secondary`: `#edf0ed`)**: superfícies clínicas neutras e tags de especialidade/abordagem.
- **Alternância de Superfícies**: Off-white (`#f8f6f0`) ↔ Branco (`#ffffff`) ↔ Areia Quente (`#f4efe6`) ↔ Âncora Escuro (`#1b3c37`) para diferenciar claramente as áreas sem recorrer a cores arco-íris.
- **Grafite Institucional (`--foreground`)**: `#262624` — texto principal com alto contraste.
- **Borda Areia Suave (`--border`)**: `#e4ded5` — divisórias, inputs e contornos de cards.

### Cores de Estado
- **Sucesso (`--success`)**: `#128a62`
- **Aviso (`--warning`)**: `#d97706`
- **Erro (`--error`)**: `#dc2626`

---

## ✍️ Tipografia Oficial

Configurada de forma unificada em `tailwind.config.js` e `src/index.css`:
- **Display Editorial (`.font-serif`, `.font-serif-trust`)**: `'Cormorant Garamond', 'Playfair Display', 'Trust', 'Georgia', serif` — reservada para títulos editoriais grandes (`Hero`, seções institucionais), evitando uso em títulos compactos de cards (`14px`).
- **Headings de UI & Corpo (`h1`–`h4`, `.font-sans`)**: `'Plus Jakarta Sans', 'Neue Haas Grotesk', 'Inter', -apple-system, BlinkMacSystemFont, sans-serif` — alta legibilidade e contraste em formulários, cards e painéis.

---

## ♿ Acessibilidade & Contraste (WCAG 2.1 AA+)

| Combinação | Uso recomendado |
|------------|-----------------|
| `#1b3c37` sobre `#f8f6f0` / `#ffffff` | Títulos, links e bordas de foco |
| `#f0ebe1` sobre `#1b3c37` | Texto de botões primários e rodapé |
| `#1b3c37` sobre `#c9baa3` / `#edf0ed` | Badges e CTAs sobre fundo Areia ou Sálvia |
| `#262624` sobre `#ffffff` / `#f8f6f0` | Corpo de texto e formulários |

---

**Última atualização**: Dezembro de 2026
