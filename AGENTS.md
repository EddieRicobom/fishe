# Fishe

- Mantenha o jogo desktop em pt-BR, sem backend, login, CDN, hotlink ou rede durante a partida. Use TypeScript estrito, Vite e Three.js. Verifique desktop a partir de 1280×720 e celulares em retrato e paisagem com controles de toque.
- Para instalar use `npm ci`. Desenvolva com `npm run dev`. Execute `npm run verify` a cada etapa integrada e `npm run smoke` sobre o build após alterações de renderização, entrada ou UI. O Chromium é instalado com `npx playwright install chromium --only-shell`.
- `src/core` contém a simulação independente de DOM e WebGL. Use o RNG com seed para o que afeta a partida. `src/data` reúne conteúdo e textos. `src/render` desenha as entidades. `src/ui` lê o estado e dispara ações. `src/main.ts` integra cena, entrada, pausa e áudio.
- Reutilize as definições de ondas de `src/render/waves.ts` no shader, na boia e no casco. Preserve a opção de movimento reduzido. Libere recursos de GPU e evite listeners duplicados.
- Preserve saves. Altere a versão, implemente migração e cubra-a no Vitest quando mudar o contrato. Não exponha atalhos de teste no build.
- Registre origem e licença dos recursos novos. Mantenha `base: './'` e valide o build em um subdiretório.
- Preserve alterações do usuário. Faça commits locais pequenos por etapa. Push e deploy exigem autorização explícita para a tarefa atual. Não envie segredos, caches, relatórios ou o diretório `dist/` ao Git.
