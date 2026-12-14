# Maré Rara · desenho da primeira entrega

## Expedições

Exploração contemplativa, pesca legível, ameaças anunciadas, coleção e progressão orientam cada viagem. O cais concentra quatro encomendas, estoque, aquário, oficina e catálogo. O jogador escolhe horário e isca, pesca no barco e pode alternar entre mergulhos e superfície antes de voltar. Oito minutos de simulação correspondem a um dia. A previsão alterna entre tempo aberto e chuva após o retorno.

O Recife Costeiro vai da superfície até 20 m. A Zona Crepuscular continua até 44 m. A licença exige nível 2, Oficina, Sala de Pesquisa e Cilindro II. Cada uma das seis linhas de equipamento tem três níveis. O mercado melhora as vendas, e o aquário ampliado gera renda em expedições com coleta ou de pelo menos 30 s. As encomendas vencidas são renovadas para evitar bloqueios.

A vara alterna espera, mordida, recolhimento e desfecho. O arpão alcança mais longe e repele ameaças. A rede agrupa até três pequenos peixes do mesmo cardume. Peso reduz velocidade e impulso consome estamina. O tubarão patrulha uma área maior e a moreia acelera em emboscadas curtas. O jogador pode se esconder nos abrigos, distrair, esquivar ou repelir. O resgate retira 38% dos exemplares da viagem, arredondados para cima, preservando registros e XP.

## Dados e extensão

- Para criar uma espécie, acrescente um ID estável e um objeto `Species` em `src/data/species.ts`. Defina faixas em metros, centímetros e quilogramas, condições, raridade de 0 a 5, valor, comportamento, pista e anatomia. Os índices de isca são mapeados em `src/core/fish.ts`. Se criar um comportamento, implemente-o também em `updateFish`. Personalize a malha em `fish-geometry.ts` ou forneça uma fábrica de modelo a `makeFish`.
- `createFish` aplica condições e pesos por seed. Cada viagem válida sem captura aumenta a chance de um encontro especial. No quarto mergulho inicial elegível, a espécie aparece. O Mosaico Errante alterna imobilidade e fuga e reduz a recarga da esquiva. A Constelação Viva percorre órbitas e amplia a reserva de ar. As recompensas são persistentes no catálogo.
- Para outro bioma, estenda `BiomeId`, `BIOMES`, a classificação por profundidade em `world.ts`, a licença em `economy.ts`, os grupos em `createFish` e o ambiente em `renderer.ts`. Posicione relevos e esconderijos em `terrain.ts` e `world.ts`. Atualize testes de cobertura e saves.
- `Game.tick` subdivide a simulação. A UI consome eventos e a cena usa pools por espécie, instâncias para cardumes e níveis de detalhe. O save v1 usa `mare-rara-save` em localStorage, com migração da v0. Capturas, trocas de cena e compras salvam imediatamente. Durante expedições há salvamento a cada sete segundos.
- A água combina ondas de Gerstner com dispersão, normais de vento, reflexos planares e espuma. A boia e o casco consultam as mesmas ondas. O horizonte é uma panorâmica projetada. O recife usa textura triplanar, névoa, luz volumétrica por amostragem e cáusticas aproximadas. O balanço usa nove amostras e amortecimento. São aproximações para tempo real, sem simulação completa de fluidos.

## Pendências e Fase 2

Medir tempos de GPU em desktops reais a 1080p no médio, com alvo de 60 fps. Ajustar contraste, comportamento de câmera perto dos recifes e dificuldade com sessões humanas mais longas. Expandir progressivamente de dois para cinco biomas, de 18 para 80 ou mais espécies, de duas para 12 anômalas e para pelo menos três tipos de predador. A primeira entrega tem oito comportamentos básicos, receitas de isca e um mercado. Novas receitas, eventos climáticos e um litoral navegável em 3D são possibilidades para a etapa seguinte.
