# Fishe · Fases 3 e 4

## Expedições e progressão

Exploração contemplativa, pesca legível, ameaças anunciadas, coleção e progressão orientam cada viagem. O cais concentra encomendas, estoque, aquário, cozinha, pesquisa, oficina e catálogo. O jogador escolhe horário e isca, pode servir um prato antes de partir e alterna entre mergulhos e superfície antes de voltar. Oito minutos de simulação correspondem a um dia; a previsão alterna entre tempo aberto e chuva após o retorno.

O Recife Costeiro vai da superfície até 20 m. A Zona Crepuscular continua até 44 m. A licença exige nível 2, Oficina, Sala de Pesquisa e Cilindro II. As cinco faixas vão até 80 m, com fundo a 100 m; as licenças valem para a expedição inteira.

### Equipamentos e economia

Cada uma das seis linhas de equipamento tem cinco níveis. Os custos crescem em quatro degraus e os bônus são cumulativos: cilindro (50–280 de ar), nadadeiras (3,1–6,5 m/s), arpão (8–16 m), rede (3,7–7,7 m e presas maiores), lanterna (9–21 m) e bolsa (36–164 kg). Os níveis III e IV exigem Oficina e reputação 3 e 5; o nível V exige reputação 8, Oficina e o projeto **Ligas de pressão**.

O mercado melhora as vendas em 25%. O aquário tem três níveis (10, 20 e 32 exemplares), renda por exemplar (3 + raridade), bônus por biomas e espécies diferentes, ração especial de 12 conchas por três viagens e +50% com **Simbiose do aquário**. A Cozinha do Chef tem três níveis e quatro receitas: caldeirada (+30 de ar), moqueca (+25% no valor das capturas), risoto (+12% de velocidade e +25 de estamina) e banquete crepuscular (+25 de ar, -20% de dano e +20% de XP). Cada porção vale por uma expedição; **Culinária de campo** faz cada receita render duas porções.

A Sala de Pesquisa libera a isca luminosa, as licenças e cinco projetos permanentes: **Acústica de cardume** (+8 pontos percentuais de encontros raros), **Conservação de ar** (-18% de consumo), **Culinária de campo**, **Simbiose do aquário** e **Ligas de pressão**. Os projetos exigem reputação, descobertas no catálogo, conchas, instalações e, em alguns casos, um projeto anterior.

### Cadeia de encomendas

São 11 etapas lineares, de **Primeira caixa** a **Festa da Maré**. A etapa seguinte só aparece desbloqueada depois da anterior; ao ser liberada, recebe um prazo novo. Encomendas vencidas e já liberadas são renovadas na viagem seguinte para evitar bloqueios. Contratos de chefe não pedem peixes: exigem a derrota do chefe correspondente e o registro persistente no save. As recompensas crescem de 92 para 900 conchas e de 32 para 220 XP.

### Combate e chefes

A vara alterna espera, mordida, recolhimento e desfecho. O arpão alcança mais longe e repele ameaças; a rede agrupa até três pequenos peixes do mesmo cardume. Peso reduz velocidade e impulso consome estamina. O tubarão patrulha uma área maior, a moreia acelera em emboscadas curtas e a barracuda-fantasma dispara em linha reta. O jogador pode se esconder nos abrigos, distrair, esquivar ou repelir. O resgate retira 38% dos exemplares da viagem, arredondados para cima, preservando registros e XP.

Os três chefes ficam em áreas abertas das camadas profundas e só aparecem quando a licença alcança a profundidade: Manta Sombria (34 m, 6 de vida), Serpente Fumegante (72 m, 9) e Leviatã Abissal (92 m, 12). O ciclo é patrulha → círculo → preparação anunciada → investida em linha reta → recuperação com ponto fraco exposto. Acertar durante a recuperação causa +2 de dano; o arpão causa de 1 a 4 conforme o nível. Aos 40% de vida o chefe fica furioso, acelera e encurta os tempos. Sair da arena faz o chefe recuar e recuperar a vida. Cada chefe só pode ser derrotado uma vez por save e concede conchas, XP e tempo recorde.

## Dados e extensão

- Para criar uma espécie, acrescente um ID estável e um objeto `Species` em `src/data/species.ts`. Defina faixas em metros, centímetros e quilogramas, condições, raridade de 0 a 5, valor, comportamento, pista e anatomia. Os índices de isca são mapeados em `src/core/fish.ts`. Se criar um comportamento, implemente-o também em `updateFish`. Personalize a malha em `fish-geometry.ts` ou forneça uma fábrica de modelo a `makeFish`.
- `src/data/bosses.ts` define chefe, bioma, profundidade, arena, tempos, dano, recompensa e aparência. `src/core/boss.ts` concentra a máquina de estados; o renderizador reutiliza a geometria procedural dos peixes.
- `src/data/progression.ts` reúne equipamentos, instalações, receitas, projetos, encomendas e licenças. `src/core/economy.ts` contém os requisitos e cálculos derivados.
- `createFish` aplica condições e pesos por seed. Cada viagem válida sem captura aumenta a chance de um encontro especial. No quarto mergulho inicial elegível, a espécie aparece. O Mosaico Errante alterna imobilidade e fuga e reduz a recarga da esquiva. A Constelação Viva percorre órbitas e amplia a reserva de ar.
- `Game.tick` subdivide a simulação. Capturas, trocas de cena, compras, cozinha, pesquisa e chefes salvam imediatamente; durante expedições há salvamento a cada sete segundos.
- O save v3 usa `mare-rara-save` em localStorage e migra as versões 0, 1 e 2. Equipamentos são limitados de I a V, instalações ausentes viram nível 0, projetos e chefes recebem padrões e vínculos inválidos caem nos controles padrão. Uma expedição antiga mantém o limite anterior até o retorno ao cais (v0/v1 ficam limitadas a 43,7 m; v2 preserva o limite dentro da licença atual). Saves v2 não tinham cozinha, pratos, pesquisa ou chefes: esses campos entram vazios e não alteram o inventário nem o catálogo.

## Fase 4 · polimento

### Balanceamento

Os custos de equipamento vão de 65–86 (nível II) a 500–620 (nível V); instalações custam 68–110 e ampliações 160–300. Projetos custam 90–220. A cadeia de encomendas e os chefes (180, 300 e 480 conchas) financiam o fim de jogo sem tornar a primeira licença dependente de sorte. Peixes raros, rede maior, ar, peso e dano dos chefes foram calibrados para que cada avanço de profundidade corresponda a uma melhoria real.

### Acessibilidade, legendas e controles

- **Configurações:** alto contraste, textos maiores, redução de movimento (também respeita `prefers-reduced-motion`), legendas e os controles anteriores de volume, sensibilidade e qualidade.
- **Legendas:** `#captions` anuncia sons e mensagens importantes em português, com `role="log"`, e some com o modal aberto, na estação (onde o aviso já aparece na dica) e quando desligada. No celular mostra apenas a legenda mais recente.
- **Controles:** as ações de teclado podem ser remapeadas na tela **Remapear controles**, com captura da próxima tecla, cancelamento por Esc, aviso de tecla repetida, restauração dos padrões e atualização imediata das dicas do HUD. Os padrões (Espaço, E, V, Q, R, F, WASD, Shift, C e P) continuam iguais.
- **Foco e leitura:** diálogos têm `aria-modal`, foco inicial no primeiro controle, ciclo de Tab preso ao diálogo e retorno ao jogo; abas usam `role="tab"`/`aria-selected`; botões de ícone e a tela de toque têm rótulos acessíveis; marcadores de requisitos usam texto e símbolos além de cor.

### Otimização e revisão visual

O renderizador reutiliza vetores e cores, evita a lista concatenada de entidades por quadro, faz culling por distância e frustum antes de buscar modelos no pool, atualiza apenas as espécies visíveis no fim do quadro e reduz a atualização do mapa de sombras em qualidade baixa/média. O HUD mantém cache dos nós DOM e só escreve quando o texto muda. O ajuste automático de qualidade continua reduzindo resolução, sombras, partículas e distância de detalhe.

A revisão visual cobriu menu, estação, barco, mergulho, aquário, telas de configuração/remapeamento, chefe em área aberta e as duas orientações do celular. As capturas ficam em `test-results/` localmente e não são versionadas; no CI, capturas são anexadas apenas em falhas. O tema une tipografia serifada itálica, papel creme, tinta azul-petróleo e acentos coral/menta, com legendas e barra de chefe em 720p–1080p e telas pequenas.

### Preparação do deploy

O build usa `base: './'`, fontes e imagens locais, sem rede durante a partida. `npm run verify` cobre tipos, lint, 110 testes Vitest e build; `npm run smoke` cobre desktop 1280×720 e 1920×1080, acessibilidade/remapeamento, chefe e celular retrato/paisagem servindo o build em `/fishe/`. O workflow do Pages valida PRs, testa o build e publica `dist/` apenas por execução manual em `main`.

## Pendências

Medir tempos de GPU em desktops reais a 1080p no médio, com alvo de 60 fps, e repetir a calibração de dificuldade dos chefes e da economia com sessões humanas longas. Novos biomas, eventos climáticos e um litoral navegável em 3D continuam como possibilidades para a etapa seguinte.
