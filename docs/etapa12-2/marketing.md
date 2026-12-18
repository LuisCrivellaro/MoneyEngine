# Auditoria dos materiais de marketing · Calda · 17/12/2026

Fontes: tarefa do Creative Producer (tsk_0mxrt53k2499848790029, parcial), Designer (tsk_0mxrt53jpbf8a6e1724b7), Copywriter (tsk_0mxrt53js8f387b185e42) e medição feita nesta sessão com `ffprobe` (FFmpeg 9.0.2), porque a guarda de permissões do Creative Producer não deixa ele rodar `ffprobe` (ver [agentes.md](agentes.md)). **Nada foi publicado, apagado ou cadastrado.**

## Inventário medido

| Item | Arquivos | Formato medido | Status |
|---|---|---|---|
| Vídeos v1, v2, v3 | `products/b01-confeitaria/marketing/assets/video/` | MP4 h264 1080×1920 com áudio AAC; 25,2 s, 31,8 s e 29,7 s | Aguardando aprovação (v1, v3); v2 aguardando revisão (rótulos do exemplo) |
| Vídeos v4, v5, v6 | `marketing/complemento/` | MP4 h264 1080×1920, 15,0 s, sem áudio | Rascunho, fora do painel |
| Artes e1 a e5 | `marketing/assets/` (8 arquivos, variações de formato) | PNG 1080×1350, 1080×1920 e 1080×1080 | Aguardando aprovação; e1 com ajuste de texto pendente |
| Artes e6 a e9 | `marketing/complemento/` | PNG 1080×1350 | Rascunho, fora do painel |
| Carrossel k1 | `marketing/assets/k1-passo-a-passo-1..5.png` | 5 PNG 1080×1350 | Aguardando aprovação |
| Carrosséis k2, k3 | `marketing/complemento/` | 3 + 3 PNG 1080×1350 | Rascunho |
| Calendário de 30 dias | `docs/etapa10/calendario.md` | Markdown | Rascunho, sem agenda (datas relativas ao lançamento) |
| Roteiros UGC u1 a u3 | `marketing/assets/u*.md` | Roteiro, **não renderizado** | Incompleto (só especificação) |

Contagem medida: 6 MP4 (todos 1080×1920) e 23 PNG de peças (19 em 1080×1350, 3 em 1080×1920, 1 em 1080×1080). Bate com o relatório da 12.1. A pasta `marketing/` tem ao todo 47 PNG e 4 JPG: os outros 24 PNG são quadros de vídeo e os 4 JPG, prévias; não são peças.

## Cálculos e promessas

- **Exemplo do bolo de R$ 30 com margem de 40%:** não existe em nenhuma peça versionada (Designer e Creative Producer procuraram em `marketing/` e `docs/`). Provavelmente era a peça do ensaio da 12.1, que ficou em `data/` na outra máquina. Se voltar a ser usado, o valor correto pela função do produto é R$ 30 ÷ (1 − taxa − imposto − 0,40); com taxa de canal de 20% e imposto 0, dá R$ 75,00; sem taxa de canal, R$ 50,00.
- **Exemplo usado nas peças (custo R$ 10, taxa 20%, margem 20%):** valores certos (R$ 16,67 pela divisão; R$ 14,00 somando, com 8,6% de sobra). Não confunde margem com markup nos valores: o cartão "somando" é o erro mostrado de propósito.
- **Ajustes de texto pendentes de aprovação** (não aplicados nas peças renderizadas, porque são material em aprovação):
  1. `content.json` (passo 3 e e1): a fórmula escrita omite o imposto. Texto proposto pelo Copywriter: "O preço mínimo é custo ÷ (1 − taxa do canal − imposto − margem). A margem é a parte do preço que sobra, não um percentual somado ao custo (isso seria markup)."
  2. Rótulos "Somando 40%" e "Dividindo por (1 − 40%)": deixar explícito que 40% = taxa 20% + margem 20%.
- **Corrigido nesta sessão** (texto factualmente errado em relação ao código): `comercial.md` passou a citar a fórmula com imposto e margem, e o exemplo 60 ÷ 0,77 como R$ 77,93 (o app arredonda para cima; o texto dizia R$ 77,92).

## Direitos e conformidade

Tudo foi gerado localmente a partir das telas reais do app (Playwright, FFmpeg, voz do Windows), sem rosto, sem marca de terceiros, sem música e sem banco de mídia. **Pendente:** conferir se a licença da voz do Windows (SAPI, "Microsoft Maria") permite uso comercial em anúncio antes de publicar v1 a v3. As políticas da Meta e da Hotmart continuam a ser conferidas na aprovação (checklist do `comercial.md`).
