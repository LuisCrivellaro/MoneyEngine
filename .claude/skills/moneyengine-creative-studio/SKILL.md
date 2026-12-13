---
name: moneyengine-creative-studio
description: Estúdio local de criativos do MoneyEngine (sem rosto e sem custo) — formatos de Meta, TikTok e YouTube, templates HTML, renderização em PNG, variações, carrosséis, vídeo com FFmpeg, narração local, legendas e capturas de software. Use em tarefas creative.image, creative.video, creative.script e creative.library, ou para produzir qualquer peça visual de anúncio ou conteúdo.
---

# Estúdio de criativos

Tudo roda na máquina, com ferramentas livres: **HTML/CSS → PNG** (Edge via Playwright), **PNG → MP4** (FFmpeg), **narração** (voz pt-BR do Windows), **legendas SRT**. Nada de rosto do Luis, nada de pessoa real sem licença.

## Comandos

| Etapa | Comando |
|---|---|
| Formatos e zonas seguras | `npm run me -- creative formats` |
| Gerar imagens em vários formatos a partir de 1 template | `npm run me -- creative render --template assets/creative-templates/oferta-simples.html --formats meta-feed-square,meta-stories-reels --out data/creative/<tarefa> --name v1 --var headline="..." --var sub="..." --var cta="..."` |
| Variáveis em arquivo (variações em lote) | `--vars-file data/creative/<tarefa>/v2.json` |
| Narração (rascunho/demonstração) | `npm run me -- creative narrate --text-file data/creative/<tarefa>/roteiro.txt --out data/creative/<tarefa>/voz.wav` |
| Vídeo de slides com fade (+ áudio, + SRT) | `npm run me -- creative video --images a.png,b.png,c.png --format meta-stories-reels --seconds 3 --audio voz.wav --captions-file legendas.txt --out data/creative/<tarefa>/video.mp4` |
| Captura de tela de software/página (demo) | `npm run me -- browse <url> --screenshot data/creative/<tarefa>/tela.png --full` |
| Navegação e interação (demo de produto) | MCP `playwright` (clicar, rolar, capturar) |

Saídas ficam em `data/creative/` (fora do Git). Peça aprovada vai para `products/<id>/` ou para o cofre como referência.

## Biblioteca

- Ângulos: `agents/creative-producer/angle-library.json` (100 ângulos). Escolha 3 a 5 por teste e diga a hipótese de cada um.
- Formatos: `me creative formats` (e nota "Biblioteca de Formatos" no cofre).
- Templates: `assets/creative-templates/*.html`. Placeholders `{{chave}}`; criar template novo = copiar um existente, manter a zona segura.
- Skills de método: `ad-creative` (ganchos, variações, fadiga), `social` (formatos orgânicos), `frontend-design` (direção visual).

## Regras de produção

1. **Hook nos 3 primeiros segundos** e texto legível no celular (mínimo ~48 px em 1080 de largura).
2. **Uma ideia por peça**; variações mudam uma coisa por vez (gancho, visual ou CTA) para o teste ser legível.
3. Respeite a zona segura do formato (Reels/TikTok: nada importante no topo e nos 35% de baixo).
4. **UGC ou avatar com IA:** só com identificação clara ("conteúdo gerado com IA" / persona artificial). Nunca simular cliente real ou depoimento.
5. Sem promessa que o produto não cumpre; nada de antes/depois fabricado, números inventados ou print falso.
6. Imagens, fontes, músicas: só de fonte com licença registrada (fontes do sistema, Google Fonts, Fontshare, ícones livres). Registre URL e licença na nota do criativo.
7. A voz do Windows soa robótica: serve para rascunho. Narração final de qualidade (ElevenLabs etc.) é ferramenta paga: **pendente** de aprovação.

## Pendências conhecidas

- Geração de imagem e vídeo por IA (fal, Runway, Higgsfield...): todas exigem conta e são pagas → pendentes.
- Remotion (motion graphics em React): gratuito para empresa de até 3 pessoas; não instalado até haver necessidade concreta de animação além de slides.

## Registro

Cada criativo: `brain new anuncio` com ângulo, hipótese, formato, arquivos, licenças e status `em-teste`.
