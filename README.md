# Fishe

[Jogar no navegador](https://eddiericobom.github.io/fishe/) · [Design e Fases 3–4](docs/DESIGN.md)

Jogo de pesca, mergulho, cozinha e pesquisa marinha em português, para um jogador. Use um navegador com WebGL 2 no computador ou celular. Depois do carregamento, a partida roda localmente, sem backend, login, CDN ou hotlink. O progresso fica no navegador e na origem do site; um save local de desenvolvimento e um save do Pages são independentes.

## Primeira expedição

Escolha a isca e o horário na estação. No barco, lance a linha e espere a mordida. Fisgue e alterne entre segurar e soltar para manter a tensão na faixa verde. Mergulhe e experimente a rede no primeiro cardume. Ao voltar, confira a cadeia de encomendas antes de vender, cozinhar ou expor a coleta. Para cruzar os 20 m, alcance o nível 2, instale a Oficina e a Sala de Pesquisa e compre o Cilindro II.

| Controle padrão | Função |
| --- | --- |
| Clique ou Espaço no barco | Lançar, fisgar e recolher. Solte para aliviar a linha |
| E | Mergulhar ou embarcar a até 2,4 m de profundidade |
| V | Voltar do barco à estação |
| Mouse ou setas | Mirar durante o mergulho |
| WASD, Shift | Nadar e acelerar |
| Espaço, C | Subir e descer |
| Q, clique | Alternar entre arpão e rede, usar o equipamento |
| R, F | Esquivar e lançar uma nuvem de isca |
| Esc ou P | Pausar, configurar, salvar e sair |

As teclas podem ser remapeadas em **Pausa → Como jogar → Remapear controles**, com opção de restaurar os padrões. A barra de fôlego se recupera perto da superfície. Em caso de resgate, o catálogo e o XP são preservados. **Novo jogo** pede confirmação antes de substituir uma partida. Em **Configurações** há volume, sensibilidade, qualidade gráfica, redução de movimento, alto contraste, textos maiores e legendas de áudio e avisos.

## Celular

Em retrato ou paisagem, toque para lançar a linha e fisgar. Segure o botão para recolher e solte para aliviar. No mergulho, deslize o direcional esquerdo até a borda para acelerar, arraste o cenário para mirar e use as setas para subir ou descer. Toque no alvo circular para capturar, no nome do equipamento para trocá-lo e em **Embarcar** a até 2,4 m de profundidade.

O nome mudou para Fishe na v0.3.0 e o save v3 lê os saves anteriores no mesmo endereço e navegador. O progresso fica em cada dispositivo.

## Progressão

São 81 espécies, incluindo 12 anômalas, três tipos de predadores e três chefes. Cada licença exige a anterior. Confira o próximo objetivo no cais e inicie outra expedição depois de instalar as melhorias.

| A partir de | Bioma | Requisitos adicionais |
| --- | --- | --- |
| 0 m | Recife Costeiro | Inicial |
| 20 m | Zona Crepuscular | Nível 2, Oficina, Sala de Pesquisa e Cilindro II |
| 44 m | Floresta de Algas | Nível 3, Cilindro III e Lanterna II |
| 62 m | Fontes Hidrotermais | Nível 4 e Lanterna III |
| 80 m | Fossa Abissal | Nível 5 e Nadadeiras III |

- **Equipamentos:** os seis itens têm cinco níveis (I–V). Os níveis IV e V exigem mais reputação; o nível V depende do projeto **Ligas de pressão**.
- **Cozinha do Chef:** três níveis e quatro receitas. Cozinhe peixes do estoque, sirva um prato e receba o bônus na expedição seguinte (ar, venda, velocidade/estamina ou defesa/XP).
- **Aquário:** três níveis de capacidade (10, 20 e 32 exemplares), renda por raridade e diversidade de biomas, ração especial por três viagens e bônus do projeto **Simbiose do aquário**.
- **Pesquisa:** cinco projetos permanentes com requisitos de reputação, descobertas, instalações e conchas: acústica, conservação de ar, culinária, simbiose e ligas de pressão.
- **Cadeia de encomendas:** 11 etapas encadeadas, de **Primeira caixa** a **Festa da Maré**. Cada etapa libera a seguinte e contratos de chefe exigem a derrota correspondente.
- **Chefes:** Manta Sombria (Zona Crepuscular), Serpente Fumegante (Fontes Hidrotermais) e Leviatã Abissal (Fossa Abissal). Eles avisam a investida, expõem o ponto fraco durante a recuperação e ficam mais agressivos com pouca vida.

## Desenvolvimento e testes

Use Node.js 24 e npm. Para desenvolver, execute `npm install` e `npm run dev`. Abra a URL indicada pelo Vite. A instalação reproduzível no CI usa `npm ci`.

- `npm run verify` executa TypeScript estrito, ESLint, Vitest e o build em `dist/`.
- `npm run build` e `npm run preview` permitem inspecionar o build local.
- Após o build, rode `npx playwright install chromium --only-shell` uma vez e `npm run smoke`. O teste serve `/fishe/` na porta 4178, cobre desktop e celular e grava capturas em `test-results/` nas duas resoluções.
- Para testes isolados, use `npm run typecheck`, `npm run lint` e `npm test`.

## Publicação

O Vite usa caminhos relativos e `base: './'`. Para servir a partir de outro diretório, copie todo o conteúdo de `dist/` para o servidor HTTP. Antes de publicar, rode `npm ci`, `npm run verify` e `npm run smoke`; o build não deve conter `dist/`, relatórios, caches nem segredos no Git.

No GitHub, selecione **Settings → Pages → GitHub Actions**. Com a versão desejada em `main` (atual `v0.4.0`), abra **Actions → Fishe • GitHub Pages → Run workflow**, escolha `main` e execute. O fluxo valida o jogo, testa o build em `/fishe/` e envia apenas `dist/` ao Pages. Pull requests executam verificação sem publicar.

## Créditos

Three.js, Lucide, Fraunces e Nunito Sans são empacotados localmente. [Licenças](public/licenses/) e [origem dos recursos gráficos](docs/ASSETS.md). O áudio é sintetizado por Web Audio.
