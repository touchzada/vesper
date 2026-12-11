# Vésper • Xadrez Bruxo

[**Baixar o jogo em HTML único**](https://github.com/touchzada/vesper/raw/refs/heads/main/Vesper.html) · [Código-fonte](https://github.com/touchzada/vesper/archive/refs/heads/main.zip)

Abra **Vesper.html** no Chrome ou Edge com WebGL 2. O jogo portátil leva junto as peças, a arte, os materiais, a trilha, os efeitos, as fontes e a IA. Dá pra jogar contra o computador sem internet.

![Duelo de bruxos sobre o tabuleiro de Vésper](docs/duelo.png)

## Partida

1. Escolha **Contra a máquina** ou **Jogar online**. Selecione o cavalo da dama ou do rei. Quem cria a sala joga de brancas.
2. Toque na peça e na casa de destino. Verde marca movimentos e vermelho marca capturas. Se o cavalo que leva o bruxo cair, o bruxo escapa e a partida continua.
3. Arraste para girar, use a roda do mouse para aproximar e aperte **C** ou o botão da câmera para alternar entre as três vistas. **Visão geral** restaura o ângulo inicial. **Esc** abre o menu. É possível pular a entrada e desligar os cortes de câmera nas capturas.
4. Ganhe por mate ou desistência. Desfazer está disponível contra a máquina. A revanche online precisa da confirmação dos dois.

## Pra jogar com um amigo

Mande uma cópia do mesmo **Vesper.html**. Os dois abrem o arquivo. Em **Jogar online**, um escolhe **Criar sala** e passa o código de seis caracteres. O outro seleciona **Entrar por código**. Cada pessoa escolhe a própria montaria. Mantenham as abas abertas.

A conexão direta usa PeerJS para encontrar o outro jogador e WebRTC com STUN para trocar os lances. Não há serviço TURN contratado. Dependendo do roteador, da rede corporativa ou da operadora, a conexão direta pode falhar. Se fechar ou recarregar a aba no modo direto, a partida cai. O arquivo não envia o jogo ou os sons para o serviço de sinalização.

## Versão com servidor próprio

O projeto inclui um servidor Node com salas WebSocket, controle de turno, validação de regras e retomada. Use Node 22.12 ou mais recente. No diretório do projeto execute os comandos a seguir.

```powershell
npm.cmd ci
npm.cmd run build
$env:HOST = "127.0.0.1"
npm.cmd start
```

Abra http://127.0.0.1:4186/ na máquina local. Se os dois já estiverem acessando a mesma instalação por HTTP, selecionem **Trocar** até aparecer **Sala neste servidor**. Uma instalação em domínio público começa nesse modo. Em localhost, a opção inicial é conexão direta. O link localhost só funciona na própria máquina.

Para hospedar, sirva na raiz do domínio, defina HOST e PORT para o ambiente e encaminhe o tráfego HTTP e a rota WebSocket /ws à mesma instância. Com HTTPS, encaminhe WSS e mantenha o cabeçalho Host original. O modo de servidor mantém as salas em memória, sem contas. A aba pode recuperar o assento ao recarregar em até 60 segundos. Reiniciar o servidor encerra as salas. Nenhum serviço foi publicado.

## Arquivos e testes

- `npm.cmd run portable` recompila o jogo e produz `../Vesper.html` para os testes. Para atualizar também a cópia baixável na raiz do repositório, execute `node portable.mjs Vesper.html` depois do build.
- `npm.cmd test` executa os oito testes da IA e do servidor.
- `node tests/bot-match.mjs` disputa uma partida entre os níveis 1 e 2.
- `node tests/network-browser.mjs` verifica dois clientes isolados. O teste requer Chromium do Playwright.
- `node tests/match.mjs ai` testa o arquivo portátil no Chrome instalado. Os demais argumentos disponíveis são `mobile`, `p2p`, `promotion` e `ws`. Os modos mobile e ws usam a versão compilada na porta 4186. Os modos p2p e promotion fazem conexões reais pelo serviço de sinalização.
- `CREDITOS.txt` inclui as procedências e licenças. A pasta public reúne apenas os recursos usados no jogo.

