# Fishe

[Jogar no navegador](https://eddiericobom.github.io/fishe/) · [Design e Fase 2](docs/DESIGN.md)

Jogo de pesca e pesquisa marinha em português, para um jogador. Use um navegador com WebGL 2 no computador ou celular. Depois do carregamento, a partida roda localmente. O progresso fica no navegador e na origem do site. Um save local de desenvolvimento e um save do Pages são independentes.

## Primeira expedição

Escolha a isca e o horário na estação. No barco, lance a linha e espere a mordida. Fisgue e alterne entre segurar e soltar para manter a tensão na faixa verde. Mergulhe e experimente a rede no primeiro cardume. Ao voltar, confira as encomendas antes de vender ou expor a coleta. Para cruzar os 20 m, alcance o nível 2, instale a Oficina e a Sala de Pesquisa e compre o Cilindro II.

| Controle | Função |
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

A barra de fôlego se recupera perto da superfície. Em caso de resgate, o catálogo e o XP são preservados. **Novo jogo** pede confirmação antes de substituir uma partida. Para ajustar volume, sensibilidade, movimento e qualidade gráfica, abra **Configurações** no menu ou na pausa.

## Celular

Em retrato ou paisagem, toque para lançar a linha e fisgar. Segure o botão para recolher e solte para aliviar. No mergulho, deslize o direcional esquerdo até a borda para acelerar, arraste o cenário para mirar e use as setas para subir ou descer. Toque no alvo circular para capturar, no nome do equipamento para trocá-lo e em **Embarcar** a até 2,4 m de profundidade.

O nome mudou para Fishe na v0.3.0. O jogo lê os saves antigos no mesmo endereço e navegador. O progresso fica em cada dispositivo.

## Fase 2

São 81 espécies, incluindo 12 anômalas, e três tipos de predadores. Cada licença exige a anterior. Confira o próximo objetivo no cais e inicie outra expedição depois de instalar as melhorias.

| A partir de | Bioma | Requisitos adicionais |
| --- | --- | --- |
| 0 m | Recife Costeiro | Inicial |
| 20 m | Zona Crepuscular | Nível 2, Oficina, Sala de Pesquisa e Cilindro II |
| 44 m | Floresta de Algas | Nível 3, Cilindro III e Lanterna II |
| 62 m | Fontes Hidrotermais | Nível 4 e Lanterna III |
| 80 m | Fossa Abissal | Nível 5 e Nadadeiras III |

## Desenvolvimento e testes

Use Node.js 24 e npm. Para desenvolver, execute `npm install` e `npm run dev`. Abra a URL indicada pelo Vite. A instalação reproduzível no CI usa `npm ci`.

- `npm run verify` executa TypeScript estrito, ESLint, Vitest e o build em `dist/`.
- `npm run build` e `npm run preview` permitem inspecionar o build local.
- Após o build, rode `npx playwright install chromium --only-shell` uma vez e `npm run smoke`. O teste serve `/fishe/` na porta 4178 e grava capturas em `test-results/` nas duas resoluções.
- Para testes isolados, use `npm run typecheck`, `npm run lint` e `npm test`.

## Publicação

O Vite usa caminhos relativos. Para servir a partir de outro diretório, copie todo o conteúdo de `dist/` para o servidor HTTP. No GitHub, selecione **Settings → Pages → GitHub Actions**. Com a versão desejada em `main`, abra **Actions → Fishe • GitHub Pages → Run workflow**, escolha `main` e execute. O fluxo valida o jogo, testa o build e envia apenas `dist/` ao Pages. Pull requests executam verificação sem publicar.

## Créditos

Three.js, Lucide, Fraunces e Nunito Sans são empacotados localmente. [Licenças](public/licenses/) e [origem dos recursos gráficos](docs/ASSETS.md). O áudio é sintetizado por Web Audio.
